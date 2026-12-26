// Draws the picture a student can post when a paper reaches a zone. No name or number is on it.
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const local = /^(localhost|127\.)/.test(location.hostname);
export const link = plan => `${location.origin}/${plan}?src=share`;

export async function makeCard(p, zone, title) {
  await Promise.all(['700 80px Carlito', '400 40px Carlito'].map(f => document.fonts.load(f)));
  const logo = await load('/img/logo.png'), c = document.createElement('canvas'), W = 1080, H = 1920, x = c.getContext('2d');
  c.width = W; c.height = H;
  x.fillStyle = '#0c2145'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#e0b83c'; x.fillRect(0, 0, W, 24);
  x.fillStyle = '#fff'; x.beginPath(); x.roundRect(200, 180, 680, 210, 16); x.fill(); x.drawImage(logo, 240, 204, 600, 600 * logo.height / logo.width);
  x.textAlign = 'center';
  const say = (t, y, size, color, weight = 700) => { // shrinks a long line until it fits
    do { x.font = `${weight} ${size}px Carlito, sans-serif`; size -= 4; } while (x.measureText(t).width > 920);
    x.fillStyle = color; x.fillText(t, W / 2, y);
  };
  say('I reached the', 620, 76, '#fff', 400);
  say(zone, 790, 176, '#e0b83c');
  say(`in ${p.name}`, 920, 104, '#fff');
  const L = 90, w = 900, y = 1090, at = m => L + m / p.max * w;
  x.fillStyle = '#2a4270'; x.fillRect(L, y, w, 44);
  x.fillStyle = '#e0b83c'; x.fillRect(L, y, p.marks / p.max * w, 44);
  p.zones.forEach((m, i) => { x.fillStyle = '#fff'; x.fillRect(at(m) - 3, y - 16, 6, 76); x.font = `${p.marks >= m ? 700 : 400} 40px Carlito, sans-serif`; x.fillText(m, at(m), y + 112); x.fillText(['Pass', 'Safe', 'Score'][i], at(m), y + 158); });
  say(`${p.done} questions practised`, 1400, 72, '#fff');
  say(`60-Day Study Plan, ${title}`, 1480, 52, '#d5deef', 400);
  say('@ahmedsinstitute', 1690, 64, '#fff');
  say(local ? 'Free plan for Telangana Inter students' : location.host, 1764, 48, '#d5deef', 400);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
  return { src: c.toDataURL('image/png'), file: new File([blob], 'my-zone.png', { type: 'image/png' }) };
}
