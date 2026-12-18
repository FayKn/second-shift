"""Rebuild the soundtrack and editable beat grids with numpy and lameenc."""
import numpy as np, lameenc, json
R=44100
rng=np.random.default_rng(26)
for k,(name,bpm,key,roots,hook) in enumerate([
 ('Glass Circuit',110,38,[0,-4,3,-2],[12,19,24,22,15,19,10,14]),
 ('Night Drive',128,33,[0,3,-2,-4],[24,19,15,12,22,19,26,19]),
 ('Terminal Rush',150,36,[0,-2,-5,-4],[12,12,19,15,24,22,19,15])]):
 B=60/bpm
 mix=np.zeros((round(128*B*R),2))
 def put(b,x,pan=0):
  a=round(b*B*R)
  if a>=len(mix):return
  y=mix[a:a+len(x)]
  y+=x[:len(y),None]*np.array([1-pan,1+pan])
 def note(b,n,d,v,kind,pan=0):
  t=np.arange(int(d*B*R))/R
  p=2*np.pi*440*2**((n-69)/12)*t
  if kind=='bass': x=np.tanh(2*np.sin(p)+.68*np.sin(2*p)+.34*np.sin(3*p))
  if kind=='pad': x=(np.sin(p)+np.sin(p*1.006)+.5*np.sin(2*p))*np.minimum(t*6,1)
  if kind=='lead': x=np.sin(p+(1+k*.6)*np.exp(-12*t)*np.sin((2+k)*p))+.32*np.sin(p*2.008)
  x*=v*np.minimum(t*250,1)*np.minimum((d*B-t)*40,1)*np.exp(-t*(5 if kind=='lead' else .65))
  put(b,x,pan)
  if kind=='lead':
   put(b+.75,x*.32,-.5);put(b+1.5,x*.15,.55)
 t=np.arange(R//2)/R
 noise=rng.normal(size=len(t))
 kick=np.sin(2*np.pi*(49*t+3.9*(1-np.exp(-43*t))))*np.exp(-8*t)*.95
 snare=(noise*.25+.36*np.sin(1190*t))*np.exp(-16*t)
 hat=np.diff(noise,prepend=0)*.09*np.exp(-75*t)
 events=[]
 for bar in range(32):
  b=bar*4;r=key+roots[(bar//2)%4]
  drop=bar in [15,16,17,31]
  for j,i in enumerate([12,19,27 if r==key else 26]):
   note(b,r+i,3.98,.058,'pad',(j-1)*.52)
  for i in range(4):
   if not drop:
    if k==1 or i in [0,2]:put(b+i,kick)
    if i%2:put(b+i,snare)
    put(b+i+.5,hat,.38)
    if k==2:put(b+i+.75,hat*.5,-.4)
   if bar>=2 and bar<31 and (i%2==0 or (bar>=4 and not drop and (k==2 or i==3 or (k and bar%2)))):
    events.append([b+i,int(rng.choice([-2,-1,0,1,2])),int(rng.integers(3))])
  if not drop:
   for j in [[0,3,6,8,11,14],[2,6,10,14],[0,2,3,6,8,9,11,14]][k]:
    note(b+j/4,r+12*(j==11),.38,.29,'bass')
  for j,h in enumerate(hook):
   if (bar<4 or drop) and j%2:continue
   if bar%2 and j==6:continue
   note(b+j*.5,r+h+12*(20<=bar<28),.72,.15,'lead',(-1)**j*.22)
  if bar%8==7:put(b+3,noise*.09*t)
 mix[-2*R:]*=np.linspace(1,0,2*R)[:,None]
 enc=lameenc.Encoder();enc.set_bit_rate(160);enc.set_channels(2);enc.set_in_sample_rate(R)
 open("assets/"+str(k)+".mp3","wb").write(enc.encode((np.tanh(mix*1.35)*30000).astype("int16").tobytes())+enc.flush())
 open('assets/'+str(k)+'.js','w').write('tracks.push('+json.dumps(dict(name=name,bpm=bpm,events=events))+')')
