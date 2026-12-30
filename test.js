/* Run: node --test test.js */
const test = require('node:test'), assert = require('node:assert/strict'), { render } = require('./web/markdown.js');
test('nothing a model writes can become live HTML', () => {
  for (const bad of ['<img src=x onerror=alert(1)>', '**<script>x</script>**', '`<b>`', '[x](javascript:alert(1))', '| <i>a</i> | b |\n|--|--|\n| <u>1</u> | 2 |', '[a"onmouseover="x](https://e.com/"onclick="y)', '```html\n<script>1</script>\n```'])
    assert.doesNotMatch(render(bad), /<(script|img|u|b)[\s>]|href="javascript|"\s*on\w+="/i, bad);
});
test('ordinary Markdown', () => {
  assert.equal(render('**a** and *b*'), '<p><strong>a</strong> and <em>b</em></p>');
  assert.match(render('- a\n  - b\n- c'), /<ul><li>a<ul><li>b<\/li><\/ul><\/li><li>c<\/li><\/ul>/);
  assert.match(render('3. x\n4. y'), /<ol start="3">/);
  assert.match(render('| a | b |\n|---|--:|\n| 1 | 2 |'), /<th>a<\/th>.*text-align:right">2/);
  assert.match(render('Here:\n| a | b |\n|---|---|\n| 1 | 2 |'), /<p>Here:<\/p><div class="table">/);
  assert.equal(render('2 * 3 * 4'), '<p>2 * 3 * 4</p>');
  assert.match(render('see https://a.com/x_y.'), /href="https:\/\/a.com\/x_y"/);
});
test('code keeps its text, and unfinished code still shows while streaming', () => {
  const text = h => h.replace(/<figcaption>.*?<\/figcaption>/, '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const src = 'def f(x):  # hi\n    return "a<b" if x > 1 else \'&\'';
  assert.equal(text(render('```python\n' + src + '\n```')), src);
  assert.equal(text(render('```python\n' + src)), src);
  assert.doesNotMatch(render('```html\n<p>'), /data-do="run"/); assert.match(render('```html\n<p>\n```'), /data-do="run"/);
});
