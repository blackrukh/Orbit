"""Generate a reproducible, original Orbit space scene (no third-party game art)."""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, math, random
W,H=1920,1080
rng=np.random.default_rng(20261213)
y,x=np.mgrid[0:H,0:W].astype(np.float32)
base=np.zeros((H,W,3),np.float32)
base[:,:,0]=4+10*x/W+6*y/H
base[:,:,1]=9+18*x/W+16*y/H
base[:,:,2]=25+30*x/W+20*y/H

def glow(cx,cy,sx,sy,color,power):
    g=np.exp(-(((x-cx)/sx)**2+((y-cy)/sy)**2)*power)
    for k,c in enumerate(color):base[:,:,k]+=g*c

glow(1280,430,800,600,(8,32,83),1.6)
glow(430,270,590,310,(31,3,84),2.5)
glow(260,340,440,220,(49,7,117),1.8)
glow(490,540,400,250,(15,20,84),1.6)
glow(1560,650,570,330,(6,33,72),1.5)
# Layered nebula billows using filtered noise combined with wisps.
noise=np.zeros((H,W),np.float32)
for step,weight in [(270,1.1),(130,.65),(65,.4),(27,.16),(12,.07)]:
    layer=rng.random((max(2,H//step),max(2,W//step)))
    im=Image.fromarray((layer*255).astype('uint8')).resize((W,H),Image.Resampling.BICUBIC)
    noise+=np.asarray(im,dtype=np.float32)/255*weight
noise=(noise/noise.max())
cloud=np.clip((noise-.40)*3.2,0,1)
region=np.exp(-(((x-290)/650)**2 + ((y-390)/320)**2)*.7)
region2=np.exp(-(((x-1580)/600)**2 + ((y-790)/320)**2)*1)
for k,c in enumerate((59,28,161)):base[:,:,k]+=cloud*region*c
for k,c in enumerate((14,48,104)):base[:,:,k]+=cloud*region2*c
# diagonal interstellar violet beam
beam=np.exp(-((y-(370-.17*x+55*np.sin(x/190)))/80)**2)*np.exp(-((x-390)/700)**2)
for k,c in enumerate((15,7,53)):base[:,:,k]+=beam*c
# Earth horizon: luminous curvature across the bottom
cy=1725.0;ry=850.0;cx=960.;rx=2080.
y_horizon=cy-ry*np.sqrt(np.clip(1-((x-cx)/rx)**2,0,1))
delta=y-y_horizon
atmos=np.exp(-(delta/18)**2)+.50*np.exp(-((delta-20)/65)**2)
for k,c in enumerate((12,77,162)):base[:,:,k]+=atmos*c
edge=np.exp(-(delta/3.1)**2)
for k,c in enumerate((48,190,255)):base[:,:,k]+=edge*c
surface=np.clip(delta/235,0,1)
for k,c in enumerate((4,18,39)):
    base[:,:,k]=np.where(delta>0,base[:,:,k]*(1-surface*.92)+c*surface,base[:,:,k])
# illuminated continents through clouds below horizon
lights=np.exp(-(((x-1000)/500)**2+((y-1000)/120)**2))*np.clip(delta/100,0,1)
base[:,:,0]+=lights*36*cloud;base[:,:,1]+=lights*54*cloud;base[:,:,2]+=lights*67*cloud
# atmospheric horizon light source (bright center-right)
glow(1070,865,540,96,(36,92,153),3.8)
img=Image.fromarray(np.clip(base,0,255).astype('uint8'),'RGB')
# sparkling starfield and soft atmospheric haze
stars=Image.new('RGBA',(W,H),(0,0,0,0));d=ImageDraw.Draw(stars,'RGBA');r=random.Random(903)
for i in range(560):
    xx=r.randrange(W);yy=r.randrange(880);rad=r.choices([.45,.8,1.2,1.8,2.5],[30,35,23,10,2])[0]
    bright=r.randrange(80,226)
    d.ellipse((xx-rad,yy-rad,xx+rad,yy+rad),fill=(163+r.randrange(75),195+r.randrange(60),255,bright))
    if rad>1.7:
        d.line((xx-6,yy,xx+6,yy),fill=(105,192,255,44),width=1)
        d.line((xx,yy-6,xx,yy+6),fill=(105,192,255,44),width=1)
starsblur=stars.filter(ImageFilter.GaussianBlur(4));starsblur.putalpha(starsblur.getchannel('A').point(lambda p:int(p*.65)))
img=Image.alpha_composite(img.convert('RGBA'),starsblur)
img=Image.alpha_composite(img,stars)
# Glowing swirls near the horizon, away from interface text
haze=Image.new('RGBA',(W,H));draw=ImageDraw.Draw(haze,'RGBA')
for i in range(19):
    xx=r.randint(-350,1450);yy=r.randint(930,1230);rw=r.randint(110,400);rh=r.randint(32,85)
    draw.ellipse((xx-rw,yy-rh,xx+rw,yy+rh),fill=(75,139,218,r.randint(11,30)))
haze=haze.filter(ImageFilter.GaussianBlur(42))
img=Image.alpha_composite(img,haze)
img.convert('RGB').save('/mnt/data/Orbit/public/space-scene.webp','WEBP',quality=89,method=6)
