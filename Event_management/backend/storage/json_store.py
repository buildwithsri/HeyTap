"""Central JSON persistence: atomic replacement, backup recovery and process locking."""
from __future__ import annotations
import json, os, shutil, threading
from contextlib import contextmanager
from pathlib import Path

try:
    import fcntl
except ImportError:  # Windows
    fcntl = None
try:
    import msvcrt
except ImportError:
    msvcrt = None

class JSONStore:
    def __init__(self, data_dir: Path, backup_dir: Path):
        self.data_dir, self.backup_dir = Path(data_dir), Path(backup_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.backup_dir.mkdir(parents=True, exist_ok=True)
        self._thread_lock = threading.RLock()

    @contextmanager
    def _file_lock(self, name):
        lock_path = self.data_dir / f'.{name}.lock'
        with lock_path.open('a+b') as handle:
            if handle.seek(0, os.SEEK_END) == 0:
                handle.write(b'\0'); handle.flush()
            handle.seek(0)
            if fcntl:
                fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            elif msvcrt:
                handle.seek(0); msvcrt.locking(handle.fileno(), msvcrt.LK_LOCK, 1)
            try:
                yield
            finally:
                if fcntl: fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
                elif msvcrt:
                    handle.seek(0); msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)

    @contextmanager
    def inventory_lock(self):
        """Serialise listing edits with reservations across the related JSON files."""
        with self._thread_lock, self._file_lock("inventory"):
            yield

    def read(self, name, default):
        path = self.data_dir / f'{name}.json'
        with self._thread_lock, self._file_lock(name):
            if not path.exists():
                self._atomic_write(path, default)
                return json.loads(json.dumps(default))
            try:
                with path.open('r', encoding='utf-8') as f: value = json.load(f)
                if not isinstance(value, type(default)):
                    raise ValueError(f'{name}.json has an unexpected structure')
                return value
            except (json.JSONDecodeError, OSError, ValueError) as exc:
                backup = self.backup_dir / f'{name}.json.bak'
                if backup.exists():
                    try:
                        with backup.open('r', encoding='utf-8') as f: recovered = json.load(f)
                        if isinstance(recovered, type(default)):
                            self._atomic_write(path, recovered)
                            return recovered
                    except (OSError, json.JSONDecodeError): pass
                raise RuntimeError(f'Cannot read {name} data; no valid backup was available: {exc}') from exc

    def update(self, name, default, updater):
        """Read-modify-write one JSON document while holding its cross-process lock."""
        with self._thread_lock, self._file_lock(name):
            path = self.data_dir / f'{name}.json'
            recovered_from_backup = False
            if path.exists():
                try:
                    with path.open('r', encoding='utf-8') as f: current = json.load(f)
                    if not isinstance(current, type(default)):
                        raise ValueError(f'{name}.json has an unexpected structure')
                except (OSError, json.JSONDecodeError, ValueError) as exc:
                    backup = self.backup_dir / f'{name}.json.bak'
                    if not backup.exists():
                        raise RuntimeError(f'Cannot update {name}: current data is invalid and no backup exists.') from exc
                    with backup.open('r', encoding='utf-8') as f: current = json.load(f)
                    recovered_from_backup = True
                    if not isinstance(current, type(default)):
                        raise RuntimeError(f'Cannot update {name}: backup structure is invalid.') from exc
            else:
                current = json.loads(json.dumps(default))
            result = updater(current)
            if not isinstance(current, (dict, list)):
                raise TypeError('Updater must retain a JSON dictionary or list.')
            if path.exists() and not recovered_from_backup:
                shutil.copy2(path, self.backup_dir / f'{name}.json.bak')
            self._atomic_write(path, current)
            return result

    def write(self, name, value):
        if not isinstance(value, (dict, list)):
            raise TypeError('Only JSON dictionaries and lists may be stored.')
        with self._thread_lock, self._file_lock(name):
            path = self.data_dir / f'{name}.json'
            if path.exists():
                backup = self.backup_dir / f'{name}.json.bak'
                shutil.copy2(path, backup)
            self._atomic_write(path, value)

    @staticmethod
    def _atomic_write(path, value):
        temp = path.with_suffix(path.suffix + '.tmp')
        with temp.open('w', encoding='utf-8', newline='') as f:
            json.dump(value, f, indent=2, ensure_ascii=False)
            f.flush(); os.fsync(f.fileno())
        os.replace(temp, path)
