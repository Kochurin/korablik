"""Живой путь в чистых профилях: запуск → ссылка → открытие в новом профиле → открытка → геопозиция.
python tools/e2e.py [адрес] [папка для снимков]"""
import sys,os
from datetime import datetime,timedelta
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8803/'
OUT=sys.argv[2] if len(sys.argv)>2 else 'zapusk/shots'
os.makedirs(OUT,exist_ok=True)
with sync_playwright() as p:
    try: b=p.chromium.launch()
    except Exception: b=p.chromium.launch(channel='chrome')
    for name,opts in (('phone',dict(viewport={'width':375,'height':812},device_scale_factor=2,has_touch=True,is_mobile=True)),('desktop',dict(viewport={'width':1366,'height':800}))):
        errors=[]
        def ctx(**extra):
            c=b.new_context(locale='ru-RU',timezone_id='Europe/Moscow',accept_downloads=True,**opts,**extra)
            pg=c.new_page(); pg.on('console',lambda m:m.type=='error' and errors.append(m.text)); pg.on('pageerror',lambda e:errors.append(str(e))); return c,pg
        shot=lambda pg,n,**k:pg.screenshot(path=f'{OUT}/{name}-{n}.png',**k)
        def wide(pg): assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth'),'горизонтальная прокрутка '+pg.url
        def ad_visible(pg):
            box=pg.locator('.adbar .adbtn').bounding_box(); assert box and box['y']+box['height']<=pg.viewport_size['height'],'реклама не на первом экране'
        c,pg=ctx(); pg.goto(URL); pg.wait_for_timeout(1500); wide(pg); ad_visible(pg); shot(pg,'1-home')
        start=pg.get_by_role('link',name='Сложить кораблик'); bb=start.bounding_box(); assert bb['y']+bb['height']<=pg.viewport_size['height']; start.click()
        pg.select_option('#river','oka'); pg.wait_for_function("document.querySelector('#city').options.length>3")
        pg.select_option('#city',label='Рязань'); pg.wait_for_selector('.eta:has-text("Каспийского")'); wide(pg); shot(pg,'2-compose',full_page=True)
        pg.get_by_role('button',name='Дальше: сложить').click()
        for _ in range(4): pg.get_by_role('button',name='Сложить',exact=True).click()
        pg.get_by_role('button',name='Написать записку').click()
        pg.fill('#note','Если найдёшь меня у моря, передай ему привет из Рязани'); pg.fill('#name','Аня'); shot(pg,'3-note')
        pg.get_by_role('button',name='Пустить на воду').click(); pg.wait_for_selector('.launched'); pg.wait_for_timeout(1200); wide(pg); ad_visible(pg); shot(pg,'4-boat'); shot(pg,'5-boat-full',full_page=True)
        link=pg.url.split('&')[0]; c.close()
        # чужой человек: новый профиль, своих корабликов нет
        c,pg=ctx(permissions=['geolocation'],geolocation={'latitude':56.33,'longitude':43.99}); pg.goto(link); pg.wait_for_selector('.letter'); wide(pg)
        assert 'чужой кораблик' in pg.inner_text('.panel'); assert 'передай ему привет из Рязани' in pg.inner_text('.letter')
        assert pg.inner_text('h1').startswith('Плывёт по Оке'),pg.inner_text('h1')
        with pg.expect_download() as d: pg.get_by_role('button',name='Скачать открытку').click()
        d.value.save_as(f'{OUT}/{name}-card.png')
        with pg.expect_download() as d: pg.get_by_role('button',name='Напомнить в календаре').click()
        d.value.save_as(f'{OUT}/{name}-event.ics'); assert 'BEGIN:VEVENT' in open(f'{OUT}/{name}-event.ics',encoding='utf-8').read()
        pg.get_by_role('button',name='Крупно').click(); pg.wait_for_timeout(500); shot(pg,'6-close')
        pg.locator('input[type=range]').fill('700'); assert pg.locator('.badge').is_visible(); shot(pg,'7-ahead')
        pg.get_by_role('button',name='Вернуться в настоящее').click(); assert not pg.locator('.badge').is_visible()
        pg.goto(URL+'#new'); pg.get_by_role('button',name='Найти ближайшую').click(); pg.wait_for_selector('.hint:has-text("Ближе всего")')
        print(name,'геопозиция:',pg.locator('[role=status]').first.inner_text())
        pg.goto(URL+'#k=1.oka.zzz'); pg.wait_for_selector('h1:has-text("не нашёлся")')
        pg.goto(URL+'#my'); pg.wait_for_selector('h1:has-text("Мои")'); c.close()
        # прошедшее время: кораблик, пущенный 20 дней назад, и доплывший
        c,pg=ctx(); pg.clock.install(); pg.goto(link); pg.wait_for_selector('.letter'); later=lambda days:(pg.clock.set_system_time(datetime.now()+timedelta(days=days)),pg.clock.run_for(25000)); later(20)
        print(name,'через 20 дней:',pg.inner_text('h1'),'|',pg.inner_text('.status')); shot(pg,'8-later')
        later(90); assert pg.inner_text('h1').startswith('Доплыл'),pg.inner_text('h1'); shot(pg,'9-arrived'); c.close()
        print(name,'ok, ошибки консоли:',errors); assert not errors
    b.close()
