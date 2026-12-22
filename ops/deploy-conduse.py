#!/usr/bin/env python3
"""Deploy a successful Conduse CI build from main on the production VPS."""

import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import urllib.request
import uuid

ROOT = Path('/docker/conduse-hml')
REPO = 'https://github.com/Bubas-Software/conduse.git'
API = 'https://api.github.com/repos/Bubas-Software/conduse/actions/workflows/ci.yml/runs'
COMPOSE = ROOT / 'docker-compose.yml'
CONTAINER = 'conduse-hml-app-1'


def run(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def output(args):
    return subprocess.check_output(args, text=True).strip()


def compose(*args, override=None, **kwargs):
    command = ['docker', 'compose', '-f', str(COMPOSE)]
    if override:
        command += ['-f', str(override)]
    return run(command + list(args), **kwargs)


def head():
    sha = output(['git', 'ls-remote', REPO, 'refs/heads/main']).split()[0]
    if not re.fullmatch(r'[0-9a-f]{40}', sha):
        raise RuntimeError('Invalid main revision')
    return sha


def ci_passed(sha):
    url = f'{API}?branch=main&event=push&head_sha={sha}&per_page=20'
    request = urllib.request.Request(url, headers={'User-Agent': 'conduse-deploy'})
    with urllib.request.urlopen(request, timeout=30) as response:
        runs = json.load(response)['workflow_runs']
    return any(r['head_sha'] == sha and r['status'] == 'completed'
               and r['conclusion'] == 'success' for r in runs)


def write_private(path, content):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as stream:
        stream.write(content)


def replace_compose(content):
    temporary = ROOT / f'.compose-write-{uuid.uuid4().hex}'
    write_private(temporary, content)
    os.replace(temporary, COMPOSE)


def healthy(sha, seconds=120):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        try:
            status = output(['docker', 'inspect', '--format', '{{.State.Health.Status}}', CONTAINER])
            revision = output(['docker', 'exec', CONTAINER, 'cat', '/release/RELEASE'])
            if status == 'healthy' and revision == sha:
                with urllib.request.urlopen('http://127.0.0.1:3002/', timeout=10) as response:
                    if response.status == 200:
                        return True
        except (OSError, subprocess.CalledProcessError):
            pass
        time.sleep(5)
    return False


def deploy():
    os.chdir(ROOT)
    with (ROOT / '.auto-deploy.lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print('Deployment already running', flush=True)
            return
        sha = head()
        current = output(['docker', 'exec', CONTAINER, 'cat', '/release/RELEASE'])
        if sha == current:
            print(f'Already deployed {sha[:12]}', flush=True)
            return
        if not ci_passed(sha):
            print(f'Waiting for successful Conduse CI for {sha[:12]}', flush=True)
            return
        if '--check' in sys.argv:
            print(f'Ready to deploy {sha[:12]}', flush=True)
            return

        config = json.loads(subprocess.check_output(
            ['docker', 'compose', '-f', str(COMPOSE), 'config', '--format', 'json'], text=True))
        app_mount = next(v for v in config['services']['app']['volumes'] if v['target'] == '/release')
        old_key = app_mount['source']
        command = config['services']['builder']['command']
        if not isinstance(command, list) or sum(len(re.findall(r'\b[0-9a-f]{40}\b', s)) for s in command) < 2:
            raise RuntimeError('Unexpected builder command; manual review required')
        command = [re.sub(r'\b[0-9a-f]{40}\b', sha, s).replace('$', '$$') for s in command]
        key = f'release-{sha[:12]}-{uuid.uuid4().hex[:6]}'
        volume = f'conduse-hml_{key}'
        override = ROOT / f'.auto-{key}.json'
        original = COMPOSE.read_text()
        if old_key not in original:
            raise RuntimeError('Cannot locate current release in compose file')
        updated = original.replace(old_key, key)
        write_private(override, json.dumps({
            'services': {'builder': {'command': command,
                                     'volumes': [f'{key}:/release']}},
            'volumes': {key: {'external': True, 'name': volume}},
        }))
        try:
            run(['docker', 'volume', 'create', volume], stdout=subprocess.DEVNULL)
            print(f'Building {sha[:12]} in {volume}', flush=True)
            compose('run', '--rm', '--no-deps', 'builder', override=override, timeout=1200)
            revision = output(['docker', 'run', '--rm', '-v', f'{volume}:/release:ro',
                               'node:24-bookworm-slim', 'cat', '/release/RELEASE'])
            if revision != sha:
                raise RuntimeError('Built revision does not match requested revision')
            if head() != sha:
                print('Main moved during build; deferring to next check', flush=True)
                return
            backup = ROOT / f'.compose-before-{key}.yml'
            write_private(backup, original)
            replace_compose(updated)
            try:
                compose('config', '--quiet')
                compose('up', '-d', '--no-deps', 'app', timeout=180)
                if not healthy(sha):
                    raise RuntimeError('New release failed health checks')
            except Exception:
                print('Restoring previous release', flush=True)
                replace_compose(original)
                compose('up', '-d', '--no-deps', 'app', timeout=180)
                if not healthy(current):
                    print('Previous release also failed health checks', flush=True)
                raise
            print(f'Deployed and verified {sha[:12]}', flush=True)
        finally:
            override.unlink(missing_ok=True)


if __name__ == '__main__':
    deploy()
