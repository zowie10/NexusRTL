import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import shutil
import string
import subprocess
import sys
import tempfile
import threading
import time
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from typing import Literal

_LOCK = threading.Lock()
_PICKER_LOCK = threading.Lock()
_ID = r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$"


def config_path():
    base = Path(os.environ.get('APPDATA') or os.environ.get('XDG_CONFIG_HOME') or Path.home() / '.config')
    return base / 'NexusRTL' / 'storage.json'


def default_root():
    home = Path.home()
    return (home / 'Documents' if (home / 'Documents').is_dir() else home) / 'NexusRTL' / 'Sessions'


def checked_path(path):
    raw = str(path)
    path = Path(path).expanduser()
    if raw.startswith(('\\\\', '//')) or '..' in path.parts:
        raise ValueError('不允许网络共享、设备路径或 .. 路径。')
    if not path.is_absolute():
        raise ValueError('请输入后端电脑上的绝对目录路径。')
    for part in [path, *path.parents]:
        if part.is_symlink() or (hasattr(part, 'is_junction') and part.is_junction()):
            raise ValueError('保存路径不能包含符号链接或目录联接。')
    return path


def read_config():
    file = config_path()
    if file.exists():
        try:
            root = checked_path(json.loads(file.read_text(encoding='utf-8'))['root'])
        except (OSError, ValueError, KeyError, TypeError) as error:
            raise HTTPException(503, f'保存位置配置读取失败，请检查 {file}: {error}') from error
    else:
        root = checked_path(default_root())
    return {'root': str(root), 'root_id': hashlib.sha256(str(root).encode()).hexdigest(), 'location': '运行后端的电脑 / 服务器（Docker 中为容器目录）'}


def atomic_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(dir=path.parent, prefix='.nexusrtl-')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as stream:
            json.dump(data, stream, ensure_ascii=False, indent=2)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


class RootConfig(BaseModel):
    root: str = Field(min_length=1, max_length=4096)


class PickDirectoryRequest(BaseModel):
    title: str | None = Field(default=None, max_length=200)


class OpenFolderRequest(BaseModel):
    fs_path: str | None = Field(default=None, max_length=4096)
    project_id: str | None = Field(default=None, max_length=128)
    name: str | None = Field(default=None, max_length=256)
    rel_path: str | None = Field(default=None, max_length=1024)


from models import HardwareIR


class Bundle(BaseModel):
    generation_id: str = Field(pattern=_ID)
    module_name: str = Field(pattern=_ID)
    root_id: str = Field(min_length=64, max_length=64)
    rtl: str | None = Field(default=None, max_length=8_000_000)
    rtl_language: Literal['verilog', 'systemverilog'] = 'verilog'
    ir: HardwareIR | None = None
    tb: str | None = Field(default=None, max_length=8_000_000)

    class Config:
        extra = 'forbid'


def local_request(request):
    host = request.client.host if request.client else ''
    try:
        local = ipaddress.ip_address(host).is_loopback
    except ValueError:
        local = host == 'localhost'
    if not local:
        raise HTTPException(403, '此操作仅允许从后端电脑本机访问；远程服务器禁止修改保存根目录。')
    if request.url.hostname not in ('localhost', '127.0.0.1', '::1'):
        raise HTTPException(403, '存储接口仅允许后端本机主机名。')
    origin = request.headers.get('origin')
    if origin is not None:
        parsed = urlparse(origin)
        allowed_ports = {5173, 5175, 8080, 80, 443}
        allowed_ports.update(int(p) for p in os.getenv('NEXUSRTL_LOCAL_ORIGIN_PORTS', '').split(',') if p.isdigit())
        try:
            valid = parsed.scheme in ('http', 'https') and parsed.hostname in ('localhost', '127.0.0.1', '::1') and (parsed.port or (443 if parsed.scheme == 'https' else 80)) in allowed_ports and not parsed.username and not parsed.path and not parsed.query and not parsed.fragment
        except ValueError:
            valid = False
        if not valid:
            raise HTTPException(403, '不允许此网页来源访问本机存储设置。')


def pick_directory(title: str | None = None):
    if os.path.exists('/.dockerenv') or os.path.exists('/run/.containerenv') or os.environ.get('container'):
        raise RuntimeError('容器环境不支持本机目录选择，请手动输入后端绝对路径。')
    if os.name != 'nt' and not (os.environ.get('DISPLAY') or os.environ.get('WAYLAND_DISPLAY')):
        raise RuntimeError('后端没有可用的桌面环境，请手动输入绝对路径。')
    try:
        import tkinter as tk
        from tkinter import filedialog
        root = tk.Tk()
        try:
            root.withdraw()
            root.attributes('-topmost', True)
            kwargs = {'parent': root, 'mustexist': True}
            if title:
                kwargs['title'] = title
            return filedialog.askdirectory(**kwargs) or None
        finally:
            root.destroy()
    except Exception as error:
        raise RuntimeError('无法打开后端目录选择窗口，请手动输入绝对路径。') from error


_SKIP_SCAN_DIRS = {
    'windows', 'program files', 'program files (x86)', 'programdata',
    '$recycle.bin', 'system volume information', 'recovery', 'perflogs',
    'appdata', 'node_modules', '.git', '.venv', 'venv', '__pycache__',
    'msocache', 'intel', 'amd', 'nvidia',
}


def _read_project_manifest(candidate: Path) -> dict | None:
    manifest = candidate / 'nexusrtl.project.json'
    if not manifest.is_file() or manifest.is_symlink():
        return None
    try:
        data = json.loads(manifest.read_text(encoding='utf-8'))
        return data if isinstance(data, dict) else None
    except (OSError, ValueError):
        return None


def _matches_project_manifest(candidate: Path, project_id: str | None, name: str | None) -> bool:
    data = _read_project_manifest(candidate)
    if not data:
        return False
    if project_id:
        return data.get('projectId') == project_id
    return bool(name and data.get('name') == name)


def _fs_path_matches(target: Path, project_id: str | None, name: str | None) -> bool:
    data = _read_project_manifest(target)
    if project_id:
        if data is not None:
            return data.get('projectId') == project_id
        return bool(name and target.name.lower() == name.lower())
    if name:
        if data is not None and data.get('name'):
            return data.get('name') == name
        return target.name.lower() == name.lower()
    return True


def _windows_known_folders() -> list[Path]:
    result: list[Path] = []
    if os.name != 'nt':
        return result
    try:
        import winreg
        with winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            r'Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders',
        ) as key:
            for value_name in ('Desktop', 'Personal', '{374DE290-123F-4565-9164-39C4925E467B}'):
                try:
                    raw, _ = winreg.QueryValueEx(key, value_name)
                    if isinstance(raw, str) and raw.strip():
                        expanded = os.path.expandvars(raw.strip())
                        p = Path(expanded)
                        if p.is_dir():
                            result.append(p)
                except OSError:
                    continue
    except Exception:
        pass
    return result


def _safe_existing_dir(path: Path) -> Path | None:
    raw = str(path)
    if raw.startswith(('\\\\', '//')) or '..' in path.parts:
        return None
    if not path.is_absolute():
        return None
    try:
        resolved = path.resolve()
        if resolved.is_dir():
            return resolved
    except OSError:
        pass
    return path if path.is_dir() else None


def resolve_project_folder(body: OpenFolderRequest) -> Path | None:
    rel_parts = [p for p in re.split(r'[\\/]+', (body.rel_path or '').strip()) if p and p not in ('.', '..')]
    name = (body.name or '').strip()
    if not name and rel_parts:
        name = rel_parts[-1]
    if body.fs_path:
        raw_fs = str(body.fs_path).strip()
        if raw_fs.startswith(('\\\\', '//')) or '..' in Path(raw_fs).parts:
            raise ValueError('不允许网络共享、设备路径或 .. 路径。')
        target = _safe_existing_dir(Path(raw_fs).expanduser())
        if target and _fs_path_matches(target, body.project_id, name):
            return target
    if not name or '/' in name or '\\' in name or name in ('.', '..'):
        return None

    home = Path.home()
    bases: list[Path] = [
        *_windows_known_folders(),
        home / 'Desktop',
        home / 'Documents',
        home / 'Downloads',
    ]
    # 自动发现所有 OneDrive 目录（包含企业/高校版如 OneDrive - 湖南大学）
    try:
        for child in home.iterdir():
            if child.is_dir() and child.name.lower().startswith('onedrive'):
                bases.append(child)
                for sub in ('Desktop', '桌面', 'Documents', '文档'):
                    sub_dir = child / sub
                    if sub_dir.is_dir():
                        bases.append(sub_dir)
    except OSError:
        pass
    bases.append(home)
    if os.name == 'nt':
        for letter in string.ascii_uppercase:
            drive = Path(f'{letter}:\\')
            if drive.exists():
                bases.append(drive)
    try:
        cfg_root = Path(read_config()['root'])
        bases.extend([cfg_root, cfg_root.parent])
    except Exception:
        pass

    seen: set[str] = set()
    unique_bases: list[Path] = []
    direct_candidates: list[Path] = []

    def add_direct(p: Path):
        key = str(p).lower()
        if key not in seen:
            seen.add(key)
            direct_candidates.append(p)

    seen_bases: set[str] = set()
    for base in bases:
        if not base.is_dir():
            continue
        bkey = str(base).lower()
        if bkey not in seen_bases:
            seen_bases.add(bkey)
            unique_bases.append(base)
        if rel_parts:
            add_direct(base.joinpath(*rel_parts))
        add_direct(base / name)

    for candidate in direct_candidates:
        if candidate.is_dir() and _matches_project_manifest(candidate, body.project_id, name):
            safe = _safe_existing_dir(candidate)
            if safe:
                return safe

    # 按顶层根目录轮询广度扫描（最多 5 层），仅统计子目录数（不计普通文件），避免大文件夹耗尽配额
    name_lower = name.lower()
    parent_lower = rel_parts[-2].lower() if len(rel_parts) >= 2 else None
    visited_dirs: set[str] = set()
    queues: list[tuple[list[tuple[Path, int]], int]] = []
    for base in unique_bases:
        bkey = str(base).lower()
        if bkey not in visited_dirs:
            visited_dirs.add(bkey)
            queues.append(([(base, 0)], 0))

    fallback_without_manifest: Path | None = None
    max_depth = 5
    per_base_dir_limit = 3000

    active = True
    while active:
        active = False
        for idx in range(len(queues)):
            q, used = queues[idx]
            if not q or used >= per_base_dir_limit:
                continue
            active = True
            current, depth = q.pop(0)
            if depth >= max_depth:
                continue
            try:
                with os.scandir(current) as it:
                    for entry in it:
                        try:
                            if not entry.is_dir(follow_symlinks=False):
                                continue
                        except OSError:
                            continue
                        used += 1
                        if used > per_base_dir_limit:
                            break
                        cname = entry.name.lower()
                        if cname in _SKIP_SCAN_DIRS or (cname.startswith('.') and cname != name_lower):
                            continue
                        child = Path(entry.path)
                        if parent_lower and cname == parent_lower:
                            nested = child / name
                            if nested.is_dir() and _matches_project_manifest(nested, body.project_id, name):
                                safe = _safe_existing_dir(nested)
                                if safe:
                                    return safe
                        if cname == name_lower:
                            if _matches_project_manifest(child, body.project_id, name):
                                safe = _safe_existing_dir(child)
                                if safe:
                                    return safe
                            elif not body.project_id and fallback_without_manifest is None:
                                if not parent_lower or current.name.lower() == parent_lower:
                                    fallback_without_manifest = _safe_existing_dir(child)
                        if depth + 1 < max_depth:
                            ckey = entry.path.lower()
                            if ckey not in visited_dirs:
                                visited_dirs.add(ckey)
                                q.append((child, depth + 1))
            except OSError:
                pass
            queues[idx] = (q, used)

    return fallback_without_manifest


def _enum_explorer_hwnds() -> dict[int, str]:
    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    found: dict[int, str] = {}
    WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    def callback(hwnd, _lparam):
        if not user32.IsWindowVisible(hwnd):
            return True
        cls_buf = ctypes.create_unicode_buffer(64)
        user32.GetClassNameW(hwnd, cls_buf, 64)
        if cls_buf.value == 'CabinetWClass':
            length = user32.GetWindowTextLengthW(hwnd)
            title_buf = ctypes.create_unicode_buffer(length + 1)
            user32.GetWindowTextW(hwnd, title_buf, length + 1)
            found[int(hwnd)] = title_buf.value
        return True

    user32.EnumWindows(WNDENUMPROC(callback), 0)
    return found


def _activate_windows_hwnd(hwnd: int):
    import ctypes

    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    SW_RESTORE = 9
    HWND_TOPMOST = -1
    HWND_NOTOPMOST = -2
    SWP_NOMOVE = 0x0002
    SWP_NOSIZE = 0x0001
    SWP_SHOWWINDOW = 0x0040

    if user32.IsIconic(hwnd):
        user32.ShowWindow(hwnd, SW_RESTORE)
    fg = user32.GetForegroundWindow()
    cur_tid = kernel32.GetCurrentThreadId()
    fg_tid = user32.GetWindowThreadProcessId(fg, None) if fg else 0
    target_tid = user32.GetWindowThreadProcessId(hwnd, None)
    attached_fg = False
    attached_target = False
    try:
        if fg_tid and fg_tid != cur_tid:
            attached_fg = bool(user32.AttachThreadInput(cur_tid, fg_tid, True))
        if target_tid and target_tid != cur_tid:
            attached_target = bool(user32.AttachThreadInput(cur_tid, target_tid, True))
        user32.SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW)
        user32.SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW)
        user32.BringWindowToTop(hwnd)
        user32.SetForegroundWindow(hwnd)
    finally:
        if attached_target:
            user32.AttachThreadInput(cur_tid, target_tid, False)
        if attached_fg:
            user32.AttachThreadInput(cur_tid, fg_tid, False)


def _bring_explorer_to_front(target_name: str, before_hwnds: set[int]):
    target_lower = target_name.lower()
    deadline = time.monotonic() + 1.5
    while time.monotonic() < deadline:
        current = _enum_explorer_hwnds()
        new_hwnds = [h for h in current if h not in before_hwnds]
        chosen = None
        for h in new_hwnds:
            if target_lower in current[h].lower():
                chosen = h
                break
        if chosen is None and new_hwnds:
            chosen = new_hwnds[0]
        if chosen is None:
            for h, title in current.items():
                if title.lower() == target_lower or target_lower in title.lower():
                    chosen = h
                    break
        if chosen is not None:
            _activate_windows_hwnd(chosen)
            return
        time.sleep(0.06)


def open_in_file_manager(target: Path):
    if os.path.exists('/.dockerenv') or os.path.exists('/run/.containerenv') or os.environ.get('container'):
        raise RuntimeError('容器环境不支持打开本机文件资源管理器。')
    if os.name == 'nt':
        try:
            before = set(_enum_explorer_hwnds().keys())
        except Exception:
            before = set()
        try:
            import ctypes
            ctypes.windll.user32.AllowSetForegroundWindow(-1)
        except Exception:
            pass
        os.startfile(str(target))
        threading.Thread(
            target=_bring_explorer_to_front,
            args=(target.name, before),
            daemon=True,
        ).start()
    elif sys.platform == 'darwin':
        subprocess.Popen(['open', str(target)])
    else:
        if not (os.environ.get('DISPLAY') or os.environ.get('WAYLAND_DISPLAY')):
            raise RuntimeError('后端没有可用的桌面环境，无法打开文件管理器。')
        subprocess.Popen(['xdg-open', str(target)])


def create_storage_router(verify_auth, skip_auth):
    router = APIRouter(prefix='/api/storage', dependencies=[Depends(verify_auth)])

    @router.get('/config')
    def get_config(request: Request):
        if skip_auth:
            local_request(request)
        return read_config()

    @router.post('/pick-directory')
    def browse_directory(request: Request, body: PickDirectoryRequest | None = None):
        local_request(request)
        if not request.headers.get('origin'):
            raise HTTPException(403, '目录选择需要可信的本机网页来源。')
        if not _PICKER_LOCK.acquire(blocking=False):
            raise HTTPException(409, '目录选择窗口已打开，请先完成选择。')
        try:
            return {'path': pick_directory(body.title if body else None)}
        except RuntimeError as error:
            raise HTTPException(503, str(error)) from error
        finally:
            _PICKER_LOCK.release()

    @router.post('/open-folder')
    def open_folder(body: OpenFolderRequest, request: Request):
        local_request(request)
        if not request.headers.get('origin'):
            raise HTTPException(403, '打开文件夹需要可信的本机网页来源。')
        try:
            target = resolve_project_folder(body)
        except ValueError as error:
            raise HTTPException(400, str(error)) from error
        if not target:
            raise HTTPException(404, '未自动定位到该项目文件夹的本机路径，请手动指定一次文件夹位置。')
        try:
            open_in_file_manager(target)
        except (OSError, RuntimeError) as error:
            raise HTTPException(503, f'无法打开文件资源管理器：{error}') from error
        return {'path': str(target)}

    @router.put('/config')
    def set_config(body: RootConfig, request: Request):
        local_request(request)
        with _LOCK:
            try:
                root = checked_path(body.root)
                root.mkdir(parents=True, exist_ok=True)
                with tempfile.TemporaryFile(dir=root):
                    pass
                atomic_json(config_path(), {'root': str(root)})
            except (OSError, ValueError) as error:
                raise HTTPException(400, f'无法设置保存位置：{error}') from error
            return read_config()

    @router.post('/sessions')
    def save_session(body: Bundle, request: Request):
        if skip_auth:
            local_request(request)
        if not (body.rtl or body.ir or body.tb):
            raise HTTPException(400, '没有可保存的设计内容。')
        payload = body.model_dump(exclude={'root_id'})
        encoded = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode()
        if len(encoded) > 12_000_000:
            raise HTTPException(413, '设计内容过大。')
        digest = hashlib.sha256(encoded).hexdigest()
        with _LOCK:
            config = read_config()
            if body.root_id != config['root_id']:
                raise HTTPException(409, '默认保存位置已改变，请确认新位置后重试保存。')
            temporary = None
            try:
                root = checked_path(config['root'])
                root.mkdir(parents=True, exist_ok=True)
                target = checked_path(root / f'{body.module_name}_{body.generation_id}')
                if target.exists():
                    manifest = target / 'nexusrtl.session.json'
                    if manifest.is_symlink() or json.loads(manifest.read_text(encoding='utf-8')).get('digest') != digest:
                        raise HTTPException(409, '生成 ID 已存在且内容不同，未覆盖现有文件。')
                    return {'path': str(target), 'reused': True}
                temporary = Path(tempfile.mkdtemp(dir=root, prefix='.nexusrtl-'))
                rtl_suffix = '.sv' if body.rtl_language == 'systemverilog' else '.v'
                for subdir, suffix, content in [('src', rtl_suffix, body.rtl), ('ir', '.ir.json', body.ir.model_dump() if body.ir is not None else None), ('tb', '_tb.sv', body.tb)]:
                    if content is None:
                        continue
                    (temporary / subdir).mkdir()
                    text = json.dumps(content, ensure_ascii=False, indent=2) if isinstance(content, dict) else content
                    (temporary / subdir / (body.module_name + suffix)).write_text(text, encoding='utf-8')
                (temporary / 'nexusrtl.session.json').write_text(json.dumps({'digest': digest, 'generation_id': body.generation_id}), encoding='utf-8')
                temporary.rename(target)
                return {'path': str(target), 'reused': False}
            except HTTPException:
                raise
            except (OSError, ValueError) as error:
                raise HTTPException(500, f'保存失败，代码仍可复制：{error}') from error
            finally:
                if temporary and temporary.exists():
                    shutil.rmtree(temporary)
    return router
