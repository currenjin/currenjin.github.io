"""Real Jekyll publication lifecycle in a disposable copy; never adds public samples."""
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
def chapter(title, public=True, extra=''):
    return f'---\ntitle: {title}\nbook: lifecycle\nchapter_id: {title}\npublic: {str(public).lower()}\ndate: 2026-01-01\nupdated: 2026-01-02\n{extra}---\n\nFixture body {title}.\n'
with tempfile.TemporaryDirectory(prefix='archive-lifecycle-') as tmp:
    root = Path(tmp) / 'source'
    shutil.copytree(ROOT, root, ignore=shutil.ignore_patterns('.git', '.ouroboros', '_site', 'vendor', 'node_modules', '__pycache__'))
    chapters = root / '_post/books/lifecycle'
    chapters.mkdir(parents=True)
    for title in ['first', 'last', 'secret', 'future', 'draft', 'unpublished', 'orphan']:
        text = chapter(title, title != 'secret', 'draft: true\n' if title == 'draft' else 'published: false\n' if title == 'unpublished' else '')
        if title == 'future':
            text = text.replace('2026-01-01', '2099-01-01').replace('2026-01-02', '2099-01-02')
        (chapters / (title + '.md')).write_text(text)
    for slug, format_line, public in [
        ('short-lifecycle-public', 'format: short\n', True),
        ('long-lifecycle-public', '', True),
        ('short-lifecycle-private', 'format: short\n', False),
    ]:
        (root / f'_post/{slug}.md').write_text(
            f'---\ntitle: {slug}\npublic: {str(public).lower()}\n'
            f'date: 2026-01-03\nupdated: 2026-01-03\n{format_line}---\n\n'
            f'**Body of {slug}.**\n\n[Fixture link](/posts/)...\n', encoding='utf-8',
        )
    book = [{'id':'lifecycle','title':'Lifecycle fixture','intro':'Fixture only','public':True,'chapters':[{'id':'first','state':'published'}, {'id':'plan','state':'planned','title':'Planned fixture'}, {'id':'secret','state':'published'}, {'id':'future','state':'published'}, {'id':'draft','state':'published'}, {'id':'unpublished','state':'published'}, {'id':'last','state':'published'}]}]
    metadata = root / '_data/post_books.yml'
    metadata.write_text(json.dumps(book))
    command = ['docker','run','--rm','-v',f'{root}:/srv/jekyll','-v','baccalaureate-gems:/usr/local/bundle','-w','/srv/jekyll','ruby:3.1','sh','-c','JEKYLL_ENV=production bundle exec jekyll build --destination /srv/jekyll/_site']
    def build():
        shutil.rmtree(root / '_site', ignore_errors=True)
        result = subprocess.run(command, capture_output=True, text=True, timeout=100)
        assert result.returncode == 0, result.stdout + result.stderr
        return root / '_site'
    site = build()
    index = json.loads((site / 'search-index.json').read_text())
    assert sum('/lifecycle/' in x['url'] or x['url'].endswith('#lifecycle') for x in index) == 3
    for title in ['secret','future','draft','unpublished','orphan']:
        assert not (site / f'posts/chapters/lifecycle/{title}/index.html').exists()
        assert all(title not in x['url'] for x in index)
    first = (site / 'posts/chapters/lifecycle/first/index.html').read_text()
    last = (site / 'posts/chapters/lifecycle/last/index.html').read_text()
    assert first.count('class="reading-series post-reading-toc"') == 2 and first.count('집필 예정') == 2
    assert first.index('id="reading-series-top"') < first.index('Fixture body first') < first.index('id="reading-series-bottom"') < first.index('class="post-comments"')
    assert '>목록</a>' not in first
    assert '<details>' in first and '<details open' not in first
    assert 'href="/posts/chapters/lifecycle/first/" aria-current="page"' in first
    assert '다음 장 last' in first and '이전 장 first' in last
    assert 'book-toc-lifecycle' in (site / 'index.html').read_text()
    posts = (site / 'posts/index.html').read_text()
    assert 'Lifecycle fixture' in posts
    assert '<strong>Body of short-lifecycle-public.</strong>' in posts, 'Public short Post must show its rendered body in the list'
    assert 'class="date" href="/posts/short-lifecycle-public/"' in posts, 'A short Post links to its detail page from its date, not a title'
    assert '>short-lifecycle-public</a>' not in posts
    short_detail = (site / 'posts/short-lifecycle-public/index.html').read_text()
    assert '<h1' not in short_detail and 'Body of short-lifecycle-public.' in short_detail
    assert '<h1>long-lifecycle-public</h1>' in (site / 'posts/long-lifecycle-public/index.html').read_text()
    home = (site / 'index.html').read_text()
    assert '>short-lifecycle-public<' not in home and 'Body of short-lifecycle-public.' in home
    body_pattern = r'<div class="catalog-summary short-post-body">(.*?)</div>'
    home_row = next(row for row in re.findall(r'<article\b.*?</article>', home, re.S)
                    if 'href="/posts/short-lifecycle-public/"' in row)
    post_row = next(row for row in re.findall(r'<article\b.*?</article>', posts, re.S)
                    if 'href="/posts/short-lifecycle-public/"' in row)
    home_body = re.search(body_pattern, home_row, re.S)
    post_body = re.search(body_pattern, post_row, re.S)
    assert home_body and post_body and home_body[1] == post_body[1], 'Home must show the same full rendered body as Post'
    assert re.search(r'<a class="date" href="/posts/short-lifecycle-public/" target="_blank" rel="noopener noreferrer"><time datetime="2026-01-03">[^<]+</time></a>', home_row)
    assert home_row.index('</a>') < home_body.start() and 'data-kind="post"' in home_row
    assert 'short-lifecycle-private' not in home
    for html in (home_row, post_row, short_detail):
        assert '<a href="/posts/" target="_blank" rel="noopener noreferrer">Fixture link</a>...' in html
    assert posts.index('short-lifecycle-public') < posts.index('Lifecycle fixture')
    assert 'long-lifecycle-public' in posts and 'Body of long-lifecycle-public.' not in posts
    assert 'short-lifecycle-private' not in posts
    assert not (site / 'posts/short-lifecycle-private/index.html').exists()
    assert (site / 'posts/short-lifecycle-public/index.html').exists()
    short_result = next(x for x in index if x['url'] == '/posts/short-lifecycle-public/')
    assert short_result['title'] == '2026-01-03' and 'Body of short-lifecycle-public.' in short_result['summary']
    assert all('short-lifecycle-private' not in x['url'] for x in index)
    # Complete withdrawal: a public chapter cannot escape a private book.
    book[0]['public'] = False
    metadata.write_text(json.dumps(book))
    site = build()
    assert 'Lifecycle fixture' not in (site / 'posts/index.html').read_text()
    assert not (site / 'posts/chapters/lifecycle').exists()
    assert all('/lifecycle/' not in x['url'] and not x['url'].endswith('#lifecycle')
               for x in json.loads((site / 'search-index.json').read_text()))
    print('PASS real-build lifecycle: publication, planned TOC, draft/orphan exclusion, chapter navigation, search, complete withdrawal')
