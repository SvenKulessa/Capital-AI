"""Build-time synthetic ABI contract, no disk mount or provider access."""
import sqlite3
import subprocess
import sys
import sysconfig
from contextlib import closing

import sqlite_vec
from langgraph.checkpoint.sqlite import SqliteSaver  # noqa: F401
from langgraph.graph import StateGraph  # noqa: F401


def main():
    if sys.version_info[:2] != (3, 14) or not sysconfig.get_config_var('SOABI'):
        raise SystemExit('PYTHON_ABI_MISMATCH')
    # Exercise the native extension, not only its pure-Python loader.
    with closing(sqlite3.connect(':memory:')) as db:
        db.enable_load_extension(True)
        sqlite_vec.load(db)
        db.enable_load_extension(False)
        if not db.execute('SELECT vec_version()').fetchone()[0]:
            raise SystemExit('SQLITE_VEC_ABI_MISMATCH')
    # musl-built Rust executable must actually execute in the glibc image.
    result = subprocess.run(['/usr/local/bin/capital-ai-rusti-http'],
                            env={'RUSTI_HTTP_MODE': 'offline'},
                            capture_output=True, timeout=5)
    if result.returncode != 1 or b'AUTH_CONFIG_MISSING' not in result.stderr:
        raise SystemExit('RUST_PROCESS_ABI_MISMATCH')
    print('SSR05_PROCESS_ABI_PASS', sysconfig.get_config_var('SOABI'))


if __name__ == '__main__':
    main()
