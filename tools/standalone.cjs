// Offline bundle with the original paintings, two card atlases and Sound recordings.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const assets = ['parlor','iron','dawn','parts','fortunes','guardians'];
function embed(source) {
  return source.replace(/assets\/guide\/([a-z]+)\.jpg/g, (_,name)=>
    'data:image/jpeg;base64,'+fs.readFileSync(path.join(root,'assets/guide',name+'.jpg')).toString('base64')
  ).replace(/(?:\.\.\/)?assets\/(\w+)\.(png|webp)/g, (_, name, ext) => {
    if (!assets.includes(name)) throw Error('Unexpected image: ' + name);
    return 'data:image/'+ext+';base64,' + fs.readFileSync(path.join(root,'assets',name+'.'+ext)).toString('base64');
  });
}
const html = read('index.html')
  .replace(/<script src="(assets\/(?:recordings|voice)\.js)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>')
  .replace(/\s*<link rel="preload"[^>]*>/g, '')
  .replace(/<link rel="stylesheet" href="(src\/[a-z]+\.css)">/g,
    (_, file) => '<style>\n'+embed(read(file))+'\n</style>')
  .replace(/<script src="(src\/[a-z]+\.js)"><\/script>/g,
    (_, file) => '<script>\n'+embed(read(file))+'\n</script>');
if (/assets\/guide\/|\b(?:src|href)="(?:src|assets)\/|references\/|\.\.\/assets\//.test(html) || !html.includes('window.GoldRecordings=') ||
    html.split(/data:image\/(?:png|webp);base64,/).length !== assets.length+1) {
  throw Error('Unresolved game assets');
}
const dir = path.join(root,'dist');
fs.mkdirSync(dir,{ recursive:true });
const file = path.join(dir,'pachinko-pusher.html');
fs.writeFileSync(file, html);
console.log(file, Buffer.byteLength(html), 'bytes');
