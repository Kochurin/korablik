"""Картинка превью ссылки, снимки и баннер для README. Нужен запущенный сайт: python tools/pictures.py"""
from playwright.sync_api import sync_playwright
from PIL import Image
import base64,sys
URL='http://127.0.0.1:8803/'
logo='data:image/png;base64,'+base64.b64encode(open('public/svpn.png','rb').read()).decode()
with sync_playwright() as p:
    try: b=p.chromium.launch()
    except Exception: b=p.chromium.launch(channel='chrome')
    pg=b.new_page(viewport={'width':1200,'height':630}); pg.goto(URL); pg.wait_for_timeout(1500)
    pg.evaluate('''logo=>{document.querySelector('.adbar').remove();
      document.querySelector('.mapbox').style.cssText='height:630px;min-height:630px';
      const s=document.querySelector('.sheet');s.style.cssText='left:48px;bottom:48px;max-width:520px;padding:30px 34px';
      s.innerHTML='<h1 style="font-size:84px;margin:0">Кораблик</h1><p style="font-size:26px;margin:6px 0 0">Бумажный кораблик с запиской плывёт по настоящей реке к морю</p>';
      const a=document.createElement('div');a.style.cssText='position:absolute;right:40px;top:36px;display:flex;gap:14px;align-items:center;background:#172f40;color:#fff;padding:14px 24px 14px 16px;border-radius:20px';
      a.innerHTML='<img src="'+logo+'" width="72" height="72" style="border-radius:16px"><div style="line-height:1.25"><b style="font-size:34px">SkyrimVPN</b><br><span style="font-size:20px;color:#ffd9bd">Реклама · @SkyrimVPN_bot</span></div>';
      document.querySelector('.mapbox').append(a);scrollTo(0,0)}''',logo)
    pg.wait_for_timeout(700); pg.screenshot(path='zapusk/shots/og.png'); Image.open('zapusk/shots/og.png').convert('RGB').save('public/og.jpg',quality=86,optimize=True)
    pg.set_viewport_size({'width':1200,'height':280})
    pg.set_content(f'''<style>@font-face{{font-family:G;src:local("Segoe UI")}}body{{margin:0;width:1200px;height:280px;background:#172f40;color:#fff;font-family:"Segoe UI",sans-serif;display:flex;align-items:center;gap:36px;padding:0 56px;box-sizing:border-box}}</style>
      <img src="{logo}" width="168" height="168" style="border-radius:36px"><div style="flex:1;line-height:1.3"><div style="font-size:64px;font-weight:800">SkyrimVPN</div><div style="font-size:30px;color:#ffd9bd">3 дня бесплатно в Telegram</div><div style="font-size:20px;color:#b9cbd6">Реклама</div></div>
      <div style="background:#ffb27d;color:#1d1208;font-weight:800;font-size:34px;padding:24px 40px;border-radius:22px">Попробовать</div>''')
    pg.wait_for_timeout(200); pg.screenshot(path='docs/skyrimvpn.png')
    b.close()
a=Image.open('zapusk/shots/phone-1-home.png'); c=Image.open('zapusk/shots/phone-4-boat.png'); d=Image.open('zapusk/shots/phone-7-ahead.png')
s=Image.new('RGB',(1180,812),'white')
for i,im in enumerate((a,c,d)): s.paste(im.convert('RGB').resize((375,812),Image.LANCZOS),(i*402,0))
s.save('docs/screens.jpg',quality=85,optimize=True)
