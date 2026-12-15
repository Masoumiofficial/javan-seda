#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ساختِ زیپِ توزیعِ ترانه‌یار
================================================================
چرا اسکریپت و نه `zip -r`؟
  زیپِ نسخهٔ ۳.۱۸.۰ دایرکتوری‌ها را با حالتِ `0o600` ذخیره کرده بود.
  نتیجه: پس از استخراج، پوشه‌ها برای وب‌سرور قابلِ ورود نبودند و
  نصب شکست می‌خورد. `zip` این حالت را از umaskِ سیستم می‌گیرد، پس
  باید صریح تعیین شود.

  مرجعِ درست، زیپِ ۳.۱۷.۲۱ است: دایرکتوری‌ها `0o40755` و فایل‌ها
  `0o100644`.

قواعد:
  • پیش از بسته‌بندی، برابریِ محتوای CSSهای فشرده با منبع بررسی می‌شود.
  • فقط و فقط پوشهٔ `taranehyar/` وارد زیپ می‌شود (ریشهٔ قالب).
  • فایل‌های موقت، log، .DS_Store، node_modules و پوشه‌های آزمون
    هرگز وارد نمی‌شوند.
  • ترتیبِ ورودی‌ها پایدار است تا sha256 در بازسازی یکسان بماند.
  • زمانِ فایل‌ها ثابت و قابلِ تعیین است (SOURCE_DATE_EPOCH) تا
    خروجی «قابلِ بازتولید» باشد.

اجرا:
  python3 tools/build-zip.py                    # نسخه از style.css
  python3 tools/build-zip.py --version 3.18.1
  python3 tools/build-zip.py --out /tmp/x.zip
"""
import argparse
import hashlib
import os
import re
import subprocess
import sys
import time
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEME = os.path.join(ROOT, 'taranehyar')
ARTIFACTS = os.path.join(ROOT, 'artifacts')

# حالت‌های استاندارد: پوشه drwxr-xr-x، فایل -rw-r--r--
DIR_MODE = 0o40755
FILE_MODE = 0o100644

# هر چیزی که هرگز نباید در بستهٔ توزیع باشد
SKIP_DIRS = {
    '.git', '.svn', '.hg', 'node_modules', '__pycache__', '.cache-chromium',
    'tests', '.idea', '.vscode', '.sass-cache', 'coverage', 'dist', 'build',
}
SKIP_FILES = {'.DS_Store', 'Thumbs.db', '.gitignore', '.gitkeep'}

# v4.2.0 — هیچ فایلِ تشخیصیِ توسعه نباید در توزیع برود.
# این‌ها با کلید و capability محافظت می‌شدند، ولی ۱) حضورشان در قالبِ
# نصب‌شده یعنی سطحِ حملهٔ اضافی، ۲) هرگز برای کاربرِ نهایی لازم نیستند.
# منبعِ حقیقت: tools/diagnostics/
SKIP_PATTERNS_EXTRA = (
    re.compile(r'^tara-(apex|memory)-probe\.php$', re.I),
    re.compile(r'^tara-(plugin-blame|query-hunter)\.php$', re.I),
    re.compile(r'^DEBOG\.txt$', re.I),
    re.compile(r'^debug.*\.log$', re.I),
)
SKIP_PATTERNS = [
    re.compile(r'\.(log|tmp|temp|bak|swp|swo|orig|rej)$', re.I),
    re.compile(r'~$'),
    re.compile(r'^\._'),          # فایل‌های AppleDouble
    re.compile(r'\.min\.css\.map$'),
    re.compile(r'\.map$'),
]


def read_version():
    """نسخه را از سربرگِ style.css می‌خواند — تنها منبعِ حقیقت."""
    style = os.path.join(THEME, 'style.css')
    with open(style, encoding='utf-8') as f:
        head = f.read(4096)
    m = re.search(r'^Version:\s*([0-9.]+)\s*$', head, re.M)
    if not m:
        sys.exit('نسخه در taranehyar/style.css پیدا نشد.')
    return m.group(1)


def should_skip(rel_path, name, is_dir):
    # v4.2.0 — فایلِ تشخیصی هرگز در توزیع نباشد (هر جای درخت)
    if not is_dir and any(p.match(name) for p in SKIP_PATTERNS_EXTRA):
        return True

    if is_dir:
        return name in SKIP_DIRS
    if name in SKIP_FILES:
        return True
    return any(p.search(name) for p in SKIP_PATTERNS)


def collect(theme_dir):
    """فهرستِ پایدارِ (مسیرِ نسبی، مسیرِ مطلق، آیا_دایرکتوری)"""
    entries = []

    for dirpath, dirnames, filenames in os.walk(theme_dir):
        dirnames[:] = sorted(d for d in dirnames if not should_skip(dirpath, d, True))
        rel_dir = os.path.relpath(dirpath, theme_dir)
        if rel_dir != '.':
            entries.append((rel_dir.replace(os.sep, '/'), dirpath, True))

        for name in sorted(filenames):
            if should_skip(dirpath, name, False):
                continue
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, theme_dir).replace(os.sep, '/')
            entries.append((rel, full, False))

    # دایرکتوری‌ها اول (کوتاه‌ترین مسیر اول) تا ترتیب قطعی باشد
    dirs = sorted([e for e in entries if e[2]], key=lambda e: (e[0].count('/'), e[0]))
    files = sorted([e for e in entries if not e[2]], key=lambda e: e[0])
    return dirs + files


def verify_minified_css():
    """بسته‌بندی را از CSS فشردهٔ قدیمی/ناهم‌خوان بازمی‌دارد."""
    script = os.path.join(ROOT, 'tools', 'minify-css.py')
    result = subprocess.run(
        [sys.executable, script, '--check'],
        cwd=ROOT,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if result.stdout:
        print(result.stdout, end='' if result.stdout.endswith('\n') else '\n')
    if result.stderr:
        print(result.stderr, file=sys.stderr, end='' if result.stderr.endswith('\n') else '\n')
    if result.returncode != 0:
        sys.exit('CSS فشرده با منبع منطبق نیست؛ ابتدا `python3 tools/minify-css.py` را اجرا کنید.')


def build(out_path, version, epoch=None):
    if epoch is None:
        epoch = int(os.environ.get('SOURCE_DATE_EPOCH', 1700000000))

    # زمانِ ثابتِ زیپ (حداقل ۱۹۸۰)
    dt = time.gmtime(max(epoch, 315532800))
    date_time = (dt.tm_year, dt.tm_mon, dt.tm_mday, dt.tm_hour, dt.tm_min, dt.tm_sec)

    entries = collect(THEME)
    prefix = 'taranehyar'

    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    file_count = 0
    dir_count = 0
    total_bytes = 0

    with zipfile.ZipFile(out_path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        def add(name, data, mode, is_dir):
            zi = zipfile.ZipInfo(name, date_time=date_time)
            zi.external_attr = (mode << 16) | (0x10 if is_dir else 0)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.create_system = 3          # یونیکس — تا mode معنادار باشد
            z.writestr(zi, data)

        # ریشهٔ قالب
        add(prefix + '/', b'', DIR_MODE, True)
        dir_count += 1

        for rel, full, is_dir in entries:
            arc = prefix + '/' + rel
            if is_dir:
                add(arc + '/', b'', DIR_MODE, True)
                dir_count += 1
            else:
                with open(full, 'rb') as f:
                    data = f.read()
                add(arc, data, FILE_MODE, False)
                file_count += 1
                total_bytes += len(data)

    return {
        'path': out_path,
        'files': file_count,
        'dirs': dir_count,
        'raw_bytes': total_bytes,
        'zip_bytes': os.path.getsize(out_path),
        'sha256': sha256_of(out_path),
    }


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def verify(path):
    """پس از ساخت، خودِ زیپ را بازخوانی و حالت‌ها را بررسی می‌کند."""
    problems = []
    with zipfile.ZipFile(path) as z:
        bad = z.testzip()
        if bad:
            problems.append(f'CRC خراب: {bad}')

        for info in z.infolist():
            mode = info.external_attr >> 16
            is_dir = info.filename.endswith('/')
            if is_dir and mode != DIR_MODE:
                problems.append(f'حالتِ دایرکتوری {oct(mode)}: {info.filename}')
            if not is_dir and mode != FILE_MODE:
                problems.append(f'حالتِ فایل {oct(mode)}: {info.filename}')

        names = z.namelist()
        for n in names:
            if n.startswith('/') or '..' in n.split('/'):
                problems.append(f'مسیرِ ناامن: {n}')
            base = os.path.basename(n.rstrip('/'))
            if base in SKIP_FILES or any(p.search(base) for p in SKIP_PATTERNS):
                problems.append(f'فایلِ غیرمجاز: {n}')

        # سلامتِ فایل‌های کلیدی
        required = [
            'taranehyar/style.css',
            'taranehyar/functions.php',
            'taranehyar/index.php',
            'taranehyar/js/tara-player.js',
            'taranehyar/css/tara-ui.css',
            'taranehyar/inc/tara-ui.php',
        ]
        for r in required:
            if r not in names:
                problems.append(f'فایلِ لازم نیست: {r}')

    return problems


def report(r, version):
    print(f'نسخه     : {version}')
    print(f'خروجی    : {os.path.relpath(r["path"], ROOT)}')
    print(f'دایرکتوری: {r["dirs"]}')
    print(f'فایل      : {r["files"]}')
    print(f'حجمِ خام  : {r["raw_bytes"]:,} بایت')
    print(f'حجمِ زیپ  : {r["zip_bytes"]:,} بایت')
    print(f'sha256    : {r["sha256"]}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--version', default=None)
    ap.add_argument('--out', default=None)
    ap.add_argument('--no-verify', action='store_true')
    args = ap.parse_args()

    version = args.version or read_version()
    out = args.out or os.path.join(ARTIFACTS, f'taranehyar-{version}.zip')

    if not os.path.isdir(THEME):
        sys.exit('پوشهٔ taranehyar پیدا نشد.')

    verify_minified_css()
    r = build(out, version)

    if not args.no_verify:
        problems = verify(out)
        if problems:
            print('\n✗ زیپ سالم نیست:', file=sys.stderr)
            for p in problems[:25]:
                print('  · ' + p, file=sys.stderr)
            sys.exit(1)

    report(r, version)
    print('\n✓ زیپ ساخته و تأیید شد.')


if __name__ == '__main__':
    main()
