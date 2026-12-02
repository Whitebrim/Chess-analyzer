#!/usr/bin/env python3
"""Sync a local folder with a prefix of an S3 bucket. Standard library only.

    python tools/s3.py check                 what the key is allowed to do in the bucket
    python tools/s3.py pull [--force]        download the remote prefix into the local folder
    python tools/s3.py status                local and remote changes since the last sync
    python tools/s3.py push [-n] [--delete] [--force]
                                             upload local changes; -n only prints the plan

Settings come from .env in the project root (see .env.example). The last synced
state of every object (ETag, MD5, stored headers) is kept in .s3sync.json: status
and push compare against it, and push refuses to overwrite an object that was
changed on the server since then unless --force is given.
"""

import argparse
import concurrent.futures
import datetime
import hashlib
import hmac
import http.client
import json
import mimetypes
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATE_PATH = ROOT / '.s3sync.json'
TMP_DIR = ROOT / '.s3sync-tmp'
JUNK_FILES = {'Thumbs.db', 'desktop.ini', '.DS_Store'}
# Headers S3 stores with an object; push sends them again so that an upload keeps them.
KEPT_HEADERS = {'content-type', 'cache-control', 'content-disposition', 'content-encoding', 'content-language', 'expires'}
GENERIC_TYPES = {'', 'application/octet-stream', 'binary/octet-stream', 'blob'}
# mimetypes consults the Windows registry, which often maps .js to text/plain; these take precedence.
WEB_TYPES = {
    '.html': 'text/html', '.htm': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
    '.mjs': 'text/javascript', '.json': 'application/json', '.map': 'application/json',
    '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.xml': 'application/xml',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
    '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
    '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
    '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf',
}
TEXT_TYPES = {'text/html', 'text/css', 'text/javascript', 'text/plain'}
WINDOWS_RESERVED = {'CON', 'PRN', 'AUX', 'NUL', *(f'{p}{i}' for p in ('COM', 'LPT') for i in range(1, 10))}


class S3Error(Exception):
    def __init__(self, status, code, message=''):
        super().__init__(f'HTTP {status} {code}' + (f': {message}' if message else ''))
        self.status = status
        self.code = code


def xml(data):
    root = ET.fromstring(data)
    for el in root.iter():
        el.tag = el.tag.rpartition('}')[2]
    return root


def s3_error(e):
    code, message = e.reason, ''
    try:
        root = xml(e.read())
        code, message = root.findtext('Code') or code, root.findtext('Message') or ''
    except Exception:
        pass
    return S3Error(e.code, code, message)


class S3:
    """Minimal path-style S3 client signing requests with AWS Signature V4."""

    def __init__(self, endpoint, region, access_key, secret_key):
        url = urllib.parse.urlsplit(endpoint)
        self.base, self.host = f'{url.scheme}://{url.netloc}', url.netloc
        self.region, self.access_key, self.secret_key = region, access_key, secret_key

    def _request(self, method, path, query, headers, body):
        quote = urllib.parse.quote
        uri = quote(path, safe='/~')
        pairs = sorted((quote(k, safe='~'), quote(v, safe='~')) for k, v in (query or {}).items())
        qs = '&'.join(f'{k}={v}' for k, v in pairs)
        payload = hashlib.sha256(body or b'').hexdigest()
        stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
        signed = {k.lower(): ' '.join(str(v).split()) for k, v in (headers or {}).items()}
        signed.update({'host': self.host, 'x-amz-date': stamp, 'x-amz-content-sha256': payload})
        names = sorted(signed)
        canonical = '\n'.join([method, uri, qs, ''.join(f'{n}:{signed[n]}\n' for n in names), ';'.join(names), payload])
        scope = f'{stamp[:8]}/{self.region}/s3/aws4_request'
        to_sign = f'AWS4-HMAC-SHA256\n{stamp}\n{scope}\n{hashlib.sha256(canonical.encode()).hexdigest()}'
        key = ('AWS4' + self.secret_key).encode()
        for part in (stamp[:8], self.region, 's3', 'aws4_request'):
            key = hmac.new(key, part.encode(), hashlib.sha256).digest()
        signature = hmac.new(key, to_sign.encode(), hashlib.sha256).hexdigest()
        signed['authorization'] = (f'AWS4-HMAC-SHA256 Credential={self.access_key}/{scope}, '
                                   f'SignedHeaders={";".join(names)}, Signature={signature}')
        url = self.base + uri + (f'?{qs}' if qs else '')
        return urllib.request.Request(url, data=body, method=method, headers=signed)

    def open(self, method, bucket='', key=None, query=None, headers=None, body=None):
        path = '/' + bucket + ('' if key is None else '/' + key)
        for attempt in range(4):
            try:
                return urllib.request.urlopen(self._request(method, path, query, headers, body), timeout=120)
            except urllib.error.HTTPError as e:
                if e.code < 500 or attempt == 3:
                    raise s3_error(e) from None
            except OSError:
                if attempt == 3:
                    raise
            time.sleep(2 ** attempt)

    def call(self, *args, **kwargs):
        with self.open(*args, **kwargs) as resp:
            return resp.headers, resp.read()

    def list_buckets(self):
        return [b.findtext('Name') for b in xml(self.call('GET')[1]).iter('Bucket')]

    def location(self, bucket):
        return xml(self.call('GET', bucket, query={'location': ''})[1]).text or ''

    def _pages(self, bucket, query):
        query = {'list-type': '2', **query}
        while True:
            page = xml(self.call('GET', bucket, query=query)[1])
            yield page
            if page.findtext('IsTruncated') != 'true':
                return
            query['continuation-token'] = page.findtext('NextContinuationToken')

    def list_objects(self, bucket, prefix):
        return [{'key': c.findtext('Key'), 'etag': (c.findtext('ETag') or '').strip('"').lower(),
                 'size': int(c.findtext('Size')), 'last_modified': c.findtext('LastModified')}
                for page in self._pages(bucket, {'prefix': prefix}) for c in page.iter('Contents')]

    def list_dirs(self, bucket, prefix):
        return [p.findtext('Prefix') for page in self._pages(bucket, {'prefix': prefix, 'delimiter': '/'})
                for p in page.iter('CommonPrefixes')]

    def head(self, bucket, key):
        return self.call('HEAD', bucket, key)[0]

    def put(self, bucket, key, body, headers):
        return (self.call('PUT', bucket, key, headers=headers, body=body)[0].get('ETag') or '').strip('"').lower()

    def delete(self, bucket, key):
        self.call('DELETE', bucket, key)

    def download(self, bucket, key, dest):
        """Stream an object into dest atomically; return (md5 hex, response headers)."""
        TMP_DIR.mkdir(exist_ok=True)
        tmp = TMP_DIR / f'{uuid.uuid4().hex}.part'
        for attempt in range(3):
            md5 = hashlib.md5()
            try:
                with self.open('GET', bucket, key) as resp, open(tmp, 'wb') as out:
                    while chunk := resp.read(1 << 20):
                        md5.update(chunk)
                        out.write(chunk)
                    headers = resp.headers
                break
            except (OSError, http.client.HTTPException):
                if attempt == 2:
                    tmp.unlink(missing_ok=True)
                    raise
                time.sleep(2 ** attempt)
        dest.parent.mkdir(parents=True, exist_ok=True)
        os.replace(tmp, dest)
        return md5.hexdigest(), headers


def load_config(dir_override=None):
    env = {}
    path = ROOT / '.env'
    if path.is_file():
        for line in path.read_text(encoding='utf-8-sig').splitlines():
            name, sep, value = line.partition('=')
            if sep and not name.lstrip().startswith('#'):
                env[name.strip()] = value.strip().strip('\'"')
    for key in ('S3_ENDPOINT', 'S3_REGION', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_BUCKET', 'S3_PREFIX', 'LOCAL_DIR'):
        if os.environ.get(key):
            env[key] = os.environ[key].strip()
    # A non-empty prefix is required so that a sync can never touch the rest of the bucket.
    env['S3_PREFIX'] = env.get('S3_PREFIX', '').strip('/')
    missing = [n for n in ('S3_ENDPOINT', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_BUCKET', 'S3_PREFIX')
               if not env.get(n)]
    if missing:
        sys.exit(f'missing S3 config ({", ".join(missing)}): set env vars or copy .env.example to .env')
    local_rel = dir_override or env.get('LOCAL_DIR') or 'dist'
    local_dir = Path(local_rel) if os.path.isabs(local_rel) else ROOT / local_rel
    return {
        'endpoint': env['S3_ENDPOINT'].rstrip('/'),
        'region': env.get('S3_REGION') or 'garage',
        'access_key': env['S3_ACCESS_KEY_ID'],
        'secret_key': env['S3_SECRET_ACCESS_KEY'],
        'bucket': env['S3_BUCKET'],
        'prefix': env['S3_PREFIX'] + '/',
        'local': local_dir,
    }


def load_state(cfg):
    if not STATE_PATH.is_file():
        return {'bucket': cfg['bucket'], 'prefix': cfg['prefix'], 'objects': {}}
    state = json.loads(STATE_PATH.read_text(encoding='utf-8'))
    if (state['bucket'], state['prefix']) != (cfg['bucket'], cfg['prefix']):
        sys.exit(f'{STATE_PATH.name} belongs to {state["bucket"]}/{state["prefix"]}, '
                 f'not {cfg["bucket"]}/{cfg["prefix"]}')
    return state


def save_state(state):
    state['objects'] = dict(sorted(state['objects'].items()))
    tmp = STATE_PATH.with_name(STATE_PATH.name + '.tmp')
    tmp.write_text(json.dumps(state, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    os.replace(tmp, STATE_PATH)


def local_path(cfg, rel):
    """File under the local folder for an object key relative to the prefix, or None if it can't be one."""
    parts = rel.split('/')
    for part in parts:
        if (part in ('', '.', '..') or part != part.rstrip(' .') or part.split('.')[0].upper() in WINDOWS_RESERVED
                or any(c in '<>:"\\|?*' or ord(c) < 32 for c in part)):
            return None
    return cfg['local'].joinpath(*parts)


def scan_local(cfg):
    files = {}
    for dirpath, _, names in os.walk(cfg['local']):
        for name in names:
            if name not in JUNK_FILES:
                path = Path(dirpath, name)
                files[path.relative_to(cfg['local']).as_posix()] = path
    return files


def md5_file(path):
    digest = hashlib.md5()
    with open(path, 'rb') as f:
        while chunk := f.read(1 << 20):
            digest.update(chunk)
    return digest.hexdigest()


def remote_objects(s3, cfg):
    p = cfg['prefix']
    return {o['key'][len(p):]: o for o in s3.list_objects(cfg['bucket'], p) if not o['key'].endswith('/')}


def changes(cfg, state, remote=None):
    """Compare the local folder (and the remote listing, if given) with the last synced state."""
    tracked = state['objects']
    local = {rel: md5_file(path) for rel, path in scan_local(cfg).items()}
    found = {
        'added': [r for r in local if r not in tracked],
        'modified': [r for r in local if r in tracked and local[r] != tracked[r]['md5']],
        'deleted': [r for r in tracked if r not in local],
    }
    if remote is not None:
        found.update({
            'remote added': [r for r in remote if r not in tracked],
            'remote modified': [r for r in remote if r in tracked and remote[r]['etag'] != tracked[r]['etag']],
            'remote deleted': [r for r in tracked if r not in remote],
        })
    return {kind: sorted(rels) for kind, rels in found.items()}, local


def stored_headers(headers):
    return {k.lower(): v for k, v in headers.items() if k.lower() in KEPT_HEADERS or k.lower().startswith('x-amz-meta-')}


def mime(content_type):
    return content_type.split(';')[0].strip().lower()


def guess_type(rel, state):
    """Content-Type for an upload: what the bucket already uses for this extension, else a known web type."""
    ext = os.path.splitext(rel)[1].lower()
    used = Counter(o['headers'].get('content-type', '') for k, o in state['objects'].items()
                   if os.path.splitext(k)[1].lower() == ext)
    used = [t for t, _ in used.most_common() if mime(t) not in GENERIC_TYPES]
    if used:
        return used[0]
    guess = WEB_TYPES.get(ext) or mimetypes.guess_type(rel)[0] or 'application/octet-stream'
    return guess + '; charset=utf-8' if guess in TEXT_TYPES else guess


def upload_headers(rel, state):
    headers = dict(state['objects'].get(rel, {}).get('headers', {}))
    if mime(headers.get('content-type', '')) in GENERIC_TYPES:
        headers['content-type'] = guess_type(rel, state)
    return headers


def human(n):
    for unit in ('B', 'KB', 'MB'):
        if n < 1024:
            return f'{n:.0f} {unit}' if unit == 'B' else f'{n:.1f} {unit}'
        n /= 1024
    return f'{n:.1f} GB'


def now_iso():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def cmd_check(s3, cfg, args):
    bucket, prefix = cfg['bucket'], cfg['prefix']
    print(f'{cfg["endpoint"]}  bucket {bucket}  prefix {prefix}  key {cfg["access_key"][:10]}...')
    passed = {}

    def step(name, fn):
        try:
            detail = fn()
        except Exception as e:
            passed[name] = False
            print(f'  FAIL  {name}: {e}')
        else:
            passed[name] = True
            print(f'  ok    {name}' + (f': {detail}' if detail else ''))

    objects = []

    def list_prefix():
        objects.extend(s3.list_objects(bucket, prefix))
        return f'{len(objects)} objects, {human(sum(o["size"] for o in objects))}'

    def read_existing():
        obj = min(objects, key=lambda o: o['size'])
        body = s3.call('GET', bucket, obj['key'])[1]
        if '-' not in obj['etag'] and hashlib.md5(body).hexdigest() != obj['etag']:
            raise RuntimeError(f'{obj["key"]}: content does not match its ETag')
        return f'{obj["key"]} ({human(len(body))})'

    test_key = f'{prefix}.access-check-{uuid.uuid4().hex[:12]}.txt'
    payload = f'access check {now_iso()}\n'.encode()

    def write():
        return f'{test_key} (ETag {s3.put(bucket, test_key, payload, {"content-type": "text/plain"})})'

    def read_back():
        if s3.call('GET', bucket, test_key)[1] != payload:
            raise RuntimeError('read back different content')
        return 'content matches'

    def delete():
        s3.delete(bucket, test_key)
        try:
            s3.head(bucket, test_key)
        except S3Error as e:
            if e.status == 404:
                return 'object is gone'
            raise
        raise RuntimeError('object still exists after DeleteObject')

    def bucket_config(subresource, summarize):
        def run():
            try:
                body = s3.call('GET', bucket, query={subresource: ''})[1]
            except S3Error as e:
                if e.status == 404:
                    return f'not configured ({e.code})'
                raise
            return summarize(xml(body))
        return run

    step('ListBuckets', lambda: ', '.join(s3.list_buckets()) or 'no buckets visible')
    step('GetBucketLocation', lambda: s3.location(bucket) or '(empty)')
    step('ListObjectsV2', list_prefix)
    if passed['ListObjectsV2'] and not objects:
        step('ListObjectsV2 (bucket root)', lambda: ', '.join(s3.list_dirs(bucket, '')) or 'bucket is empty')
    if objects:
        step('GetObject', read_existing)
    step('PutObject (test object)', write)
    if passed['PutObject (test object)']:
        step('GetObject (test object)', read_back)
        step('DeleteObject (test object)', delete)
        if not passed['DeleteObject (test object)']:
            print(f'  !!    the test object {test_key} is left in the bucket')
    step('GetBucketWebsite', bucket_config('website', lambda r: (
        f'index {r.findtext("IndexDocument/Suffix")}, error {r.findtext("ErrorDocument/Key")}')))
    step('GetBucketCors', bucket_config('cors', lambda r: f'{len(r.findall("CORSRule"))} rule(s)'))

    rights = {
        'list': passed['ListObjectsV2'],
        'read': passed.get('GetObject', passed.get('GetObject (test object)', False)),
        'write': passed['PutObject (test object)'],
        'delete': passed.get('DeleteObject (test object)', False),
    }
    print('rights: ' + ', '.join(f'{name} {"yes" if ok else "NO"}' for name, ok in rights.items()))
    if not all(rights.values()):
        sys.exit(1)


def cmd_pull(s3, cfg, args):
    state = load_state(cfg)
    tracked = state['objects']
    found, local = changes(cfg, state)
    dirty = found['added'] + found['modified'] + found['deleted']
    if dirty and not args.force:
        sys.exit('the local folder has changes since the last sync (--force discards them):\n  ' + '\n  '.join(dirty))

    remote = remote_objects(s3, cfg)
    todo, skipped, seen = [], [], set()
    for rel, obj in sorted(remote.items()):
        dest = local_path(cfg, rel)
        if dest is None or rel.lower() in seen:  # Windows paths are case-insensitive
            skipped.append(rel)
            continue
        seen.add(rel.lower())
        entry = tracked.get(rel)
        if not (entry and entry['etag'] == obj['etag'] and local.get(rel) == entry['md5']):
            todo.append((rel, obj, dest))

    def fetch(item):
        rel, obj, dest = item
        md5, headers = s3.download(cfg['bucket'], cfg['prefix'] + rel, dest)
        etag = (headers.get('ETag') or obj['etag']).strip('"').lower()
        if '-' not in etag and md5 != etag:
            raise RuntimeError(f'MD5 {md5} does not match ETag {etag}')
        mtime = datetime.datetime.fromisoformat(obj['last_modified'].replace('Z', '+00:00')).timestamp()
        os.utime(dest, (mtime, mtime))
        return rel, {'etag': etag, 'md5': md5, 'size': dest.stat().st_size,
                     'last_modified': obj['last_modified'], 'headers': stored_headers(headers)}

    errors, size = [], 0
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        futures = {pool.submit(fetch, item): item[0] for item in todo}
        for future in concurrent.futures.as_completed(futures):
            try:
                rel, entry = future.result()
            except Exception as e:
                errors.append(f'{futures[future]}: {e}')
            else:
                tracked[rel] = entry
                size += entry['size']

    removed = []
    for rel in [r for r in tracked if r not in remote]:
        path = local_path(cfg, rel)
        if path and path.is_file() and md5_file(path) == tracked[rel]['md5']:
            path.unlink()
            removed.append(rel)
        del tracked[rel]
    save_state(state)
    if TMP_DIR.is_dir() and not any(TMP_DIR.iterdir()):
        TMP_DIR.rmdir()

    print(f'{len(todo) - len(errors)} downloaded ({human(size)}), '
          f'{len(remote) - len(todo) - len(skipped)} unchanged, {len(removed)} removed locally -> {cfg["local"]}')
    for rel in removed:
        print(f'  removed  {rel}')
    for rel in skipped:
        print(f'  skipped  {rel} (not a valid local path)')
    for error in errors:
        print(f'  error    {error}')
    if errors:
        sys.exit(1)


def cmd_status(s3, cfg, args):
    state = load_state(cfg)
    found, _ = changes(cfg, state, remote_objects(s3, cfg))
    if not any(found.values()):
        print(f'in sync: {len(state["objects"])} objects in {cfg["bucket"]}/{cfg["prefix"]}')
    for kind, rels in found.items():
        for rel in rels:
            print(f'{kind:>15}  {rel}')


def cmd_push(s3, cfg, args):
    state = load_state(cfg)
    tracked = state['objects']
    if not tracked:
        sys.exit('nothing has been pulled yet: run pull first')
    remote = remote_objects(s3, cfg)
    found, local = changes(cfg, state, remote)
    # A file added on both sides with the same content only needs to be recorded.
    same = [r for r in found['added'] if r in remote and remote[r]['etag'] == local[r]]
    uploads = [r for r in found['added'] + found['modified'] if r not in same]
    deletes = found['deleted'] if args.delete else []
    # Objects changed on the server since the last sync: pushing would silently drop someone else's edit.
    conflicts = [r for r in uploads + deletes
                 if r in found['remote modified']
                 or (r in found['remote deleted'] and r in found['modified'])
                 or (r in found['remote added'] and r not in same)]
    if conflicts and not args.force:
        sys.exit('changed on the server since the last sync (pull first, or --force to overwrite):\n  '
                 + '\n  '.join(conflicts))

    plan = {rel: upload_headers(rel, state) for rel in uploads}
    for rel, headers in plan.items():
        was = tracked.get(rel, {}).get('headers', {}).get('content-type')
        note = f', was {was}' if was and was != headers['content-type'] else ''
        print(f'  upload  {rel}  ({human(cfg["local"].joinpath(*rel.split("/")).stat().st_size)}, '
              f'{headers["content-type"]}{note})')
    for rel in deletes:
        print(f'  delete  {rel}')
    if found['deleted'] and not args.delete:
        print(f'  {len(found["deleted"])} file(s) deleted locally stay on the server (--delete removes them):')
        for rel in found['deleted']:
            print(f'          {rel}')
    if not uploads and not deletes:
        print('nothing to push')
    if args.dry_run:
        return

    try:
        for rel in same:
            obj = remote[rel]
            tracked[rel] = {'etag': obj['etag'], 'md5': local[rel], 'size': obj['size'],
                            'last_modified': obj['last_modified'],
                            'headers': stored_headers(s3.head(cfg['bucket'], cfg['prefix'] + rel))}
        for rel, headers in plan.items():
            body = cfg['local'].joinpath(*rel.split('/')).read_bytes()
            md5 = hashlib.md5(body).hexdigest()
            etag = s3.put(cfg['bucket'], cfg['prefix'] + rel, body, headers) or md5
            if etag != md5:
                raise RuntimeError(f'{rel}: server ETag {etag} does not match MD5 {md5}')
            tracked[rel] = {'etag': etag, 'md5': md5, 'size': len(body), 'last_modified': now_iso(), 'headers': headers}
        for rel in deletes:
            if rel in remote:
                s3.delete(cfg['bucket'], cfg['prefix'] + rel)
            del tracked[rel]
        for rel in found['deleted']:
            if rel in found['remote deleted'] and rel in tracked:
                del tracked[rel]
    finally:
        save_state(state)
    print(f'pushed: {len(uploads)} uploaded, {len(deletes)} deleted')


def deploy_headers(rel):
    ext = os.path.splitext(rel)[1].lower()
    ctype = WEB_TYPES.get(ext) or mimetypes.guess_type(rel)[0] or 'application/octet-stream'
    if ctype in TEXT_TYPES:
        ctype += '; charset=utf-8'
    headers = {'content-type': ctype}
    if rel == 'index.html' or rel.endswith('/index.html'):
        headers['cache-control'] = 'no-cache, must-revalidate'
    elif rel.startswith('engine/') or rel.startswith('assets/') or rel.startswith('sound/'):
        headers['cache-control'] = 'public, max-age=31536000, immutable'
    elif rel.startswith('data/'):
        headers['cache-control'] = 'public, max-age=3600'
    else:
        headers['cache-control'] = 'public, max-age=3600'
    return headers


def cmd_deploy(s3, cfg, args):
    """Stateless CI/CD sync: compares local MD5 directly against live S3 ETags."""
    if not cfg['local'].is_dir():
        sys.exit(f'local directory not found: {cfg["local"]}')
    files = scan_local(cfg)
    if not files:
        sys.exit(f'local directory is empty: {cfg["local"]}')

    remote = remote_objects(s3, cfg)
    uploads = []
    skipped = 0
    for rel, path in sorted(files.items()):
        md5 = md5_file(path)
        rem = remote.get(rel)
        if rem and rem['etag'] == md5:
            skipped += 1
            continue
        uploads.append((rel, path, md5, deploy_headers(rel)))

    # Upload index.html last so clients never see a manifest pointing to missing chunks.
    uploads.sort(key=lambda item: (item[0] == 'index.html', item[0]))
    deletes = sorted(r for r in remote if r not in files) if args.delete else []

    for rel, path, _, headers in uploads:
        print(f'  upload  {rel}  ({human(path.stat().st_size)}, {headers["content-type"]}, {headers["cache-control"]})')
    for rel in deletes:
        print(f'  delete  {rel}')
    if not uploads and not deletes:
        print(f'in sync: {skipped} file(s) unchanged in {cfg["bucket"]}/{cfg["prefix"]}')
        return
    if args.dry_run:
        print(f'dry run: {len(uploads)} to upload, {skipped} unchanged, {len(deletes)} to delete')
        return

    non_index = [u for u in uploads if u[0] != 'index.html']
    index_items = [u for u in uploads if u[0] == 'index.html']

    def put_one(item):
        rel, path, md5, headers = item
        body = path.read_bytes()
        etag = s3.put(cfg['bucket'], cfg['prefix'] + rel, body, headers) or md5
        if '-' not in etag and etag != md5:
            raise RuntimeError(f'{rel}: server ETag {etag} does not match MD5 {md5}')
        return rel

    if non_index:
        with concurrent.futures.ThreadPoolExecutor(6) as pool:
            futs = [pool.submit(put_one, item) for item in non_index]
            for fut in concurrent.futures.as_completed(futs):
                fut.result()

    for item in index_items:
        put_one(item)

    for rel in deletes:
        s3.delete(cfg['bucket'], cfg['prefix'] + rel)

    print(f'deployed: {len(uploads)} uploaded, {skipped} unchanged, {len(deletes)} deleted -> {cfg["bucket"]}/{cfg["prefix"]}')


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(errors='replace')
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest='command', required=True)
    commands.add_parser('check', help='test what the key may do in the bucket')
    pull = commands.add_parser('pull', help='download the remote prefix into the local folder')
    pull.add_argument('--force', action='store_true', help='discard local changes')
    commands.add_parser('status', help='show local and remote changes since the last sync')
    push = commands.add_parser('push', help='upload local changes')
    push.add_argument('-n', '--dry-run', action='store_true', help='only print what would be done')
    push.add_argument('--delete', action='store_true', help='also delete objects whose local files were removed')
    push.add_argument('--force', action='store_true', help='overwrite objects changed on the server since the last sync')
    deploy = commands.add_parser('deploy', help='stateless sync of a build folder to S3 (for CI/CD)')
    deploy.add_argument('--dir', default=None, help='local directory to upload (default: LOCAL_DIR or dist)')
    deploy.add_argument('-n', '--dry-run', action='store_true', help='only print what would be done')
    deploy.add_argument('--delete', action='store_true', help='delete remote objects not present locally')
    args = parser.parse_args()

    cfg = load_config(dir_override=getattr(args, 'dir', None))
    s3 = S3(cfg['endpoint'], cfg['region'], cfg['access_key'], cfg['secret_key'])
    handler = {'check': cmd_check, 'pull': cmd_pull, 'status': cmd_status, 'push': cmd_push, 'deploy': cmd_deploy}[args.command]
    try:
        handler(s3, cfg, args)
    except (S3Error, OSError, ET.ParseError) as e:
        sys.exit(f'error: {e}')


if __name__ == '__main__':
    main()
