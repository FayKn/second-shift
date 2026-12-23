"""Render three original tracks and their spawn charts. Needs NumPy, SciPy and lameenc."""
from pathlib import Path
import json
import subprocess
import lameenc
import numpy as np
from scipy import signal

R = 44100
OUT = Path(__file__).parent / "assets"
TAU = np.pi * 2
tracks = [
    # Title, tempo, bars, tonic, chord roots, hook pitches in semitones.
    ("Angel Reactor", 200, 56, 38, [0,-4,3,-2],
     [12,19,19,17,15,14,12,10, 12,15,19,22,24,22,19,17,
      15,19,22,26,24,22,19,15, 17,14,10,14,17,19,17,14]),
    ("Acid Relay", 230, 64, 40, [0,1,0,-2],
     [12,12,24,13,12,7,10,13, 13,20,13,25,20,16,13,10,
      12,19,12,24,12,13,12,7, 10,17,10,22,17,13,10,11]),
    ("Redline 270", 270, 72, 36, [0,3,-2,-5],
     [24,19,15,12,24,19,22,19, 27,22,19,15,27,26,24,22,
      22,17,14,10,17,22,26,29, 19,14,11,7,19,23,26,23]),
]

def filt(x, hz, kind='lowpass', order=2):
    return signal.sosfilt(signal.butter(order, hz, btype=kind, fs=R, output='sos'),x,axis=0)

def hz(n):
    return 440*2**((n-69)/12)

def render(k, title, bpm, bars, key, roots, hook):
    B = 60/bpm
    rng = np.random.default_rng(413+k)
    length = round(bars*4*B*R)
    drums = np.zeros((length,2),np.float32)
    music = np.zeros_like(drums)
    t = np.arange(round(B*R))/R
    phase = t/B
    noise = rng.normal(size=len(t))
    def put(at, x, gain=1, pan=0, bus=drums):
        start = round(at*B*R)
        if start>=length: return
        y = bus[start:start+len(x)]
        y += gain*x[:len(y),None]*np.array([1-pan,1+pan])

    # Keep the actual drum score, including fills, gaps and layered claps.
    # The game's attack clock and the audio use the same event timestamps.
    hits = {'kick': {}, 'snare': {}, 'hat': {}}
    def strike(voice, at, sound, gain, pan=0):
        put(at, sound, gain, pan)
        t = round(at * B, 5)
        hits[voice][t] = hits[voice].get(t, 0) + gain

    # Split the punch and pitched, gated tail. Drive the midrange on a parallel bus.
    sweep = TAU*(56*t+4.8*(1-np.exp(-58*t))+1.6*(1-np.exp(-780*t)))
    transient = np.sin(sweep) + .36*np.sin(2*sweep+.2)
    punch = (.73*np.sin(sweep)+.52*filt(np.tanh(transient*6),4600))*np.exp(-t*15)
    punch += .22*filt(noise,1700,'highpass')*np.exp(-t*410)
    hats = filt(noise,8700,'highpass')*np.exp(-t*43)
    clap = filt(noise, [950,9700],'bandpass')*(np.exp(-t*27)+.6*(t<.023))
    clap += np.sin(TAU*(188*t+.84*(1-np.exp(-130*t))))*np.exp(-30*t)
    def bass(note, alt):
        f = hz(note)
        if f<40: f*=2
        if f>68: f/=2
        p = TAU*(f*t + .62*np.exp(-10*phase))
        if alt: p+=.26*np.sin(p*2)*np.sin(phase*3)
        grit = np.tanh((4+2*k)*np.sin(p+.53*np.sin(p*2+.45)+.28*np.sin(p*3)))
        grit = filt(filt(grit,120,'highpass'),[2200,3200,4100][k])
        gate = np.interp(phase,[0,.21,.4,.51,.73,.92,1],[0,0,.24,1,.9,.65,0])
        return gate*(.58*np.sin(p)+.34*grit+.08*np.sin(p*2))
    def synth(at, note, beats, level, mode, pan=0):
        u = np.arange(round(beats*B*R))/R
        f = hz(note)
        x = f*u
        env = np.minimum(1,u*190)*np.minimum(1,(len(u)/R-u)*62)
        if mode=='acid':
            p=TAU*x
            a=np.sin(p+5*np.exp(-u*17)*np.sin(2*p))
            y=np.tanh(2*a+.55*np.sin(3*p))*np.exp(-u*6)
        elif mode=='bell':
            y=(np.sin(TAU*x+1.9*np.sin(TAU*x*2.01)*np.exp(-u*13))+.33*np.sin(TAU*x*3))*np.exp(-u*4.8)
        else:
            if mode=='rave': x+=.095*np.sin(31*u)
            # Phase-spread detuned saw unison. Filter bright edges before the mix.
            y=sum(((x*ratio+offset)%1-.5) for ratio,offset in
                  [(.987,.8),(.994,.4),(1,0),(1.005,.9),(1.014,.3)])
            y=filt(np.tanh(y),1300 if mode=='pad' else 4900)
            if mode=='pad': env*=np.minimum(1,u*6)
        part=filt(env*y,170,'highpass')
        put(at,part,level,pan,music)
        if mode!='pad':
            put(at+.75,part,.33*level,-.56,music)
            put(at+1.5,part,.16*level,.56,music)

    sections=[]

    for bar in range(bars):
        b=bar*4
        chord=roots[(bar//2)%4]
        root=key+chord
        section=('intro' if bar<4 else 'break' if 24<=bar<30 else
                 'rise' if 4<=bar<8 or 30<=bar<32 or bars-12<=bar<bars-8 else
                 'outro' if bar>=bars-2 else 'drop')
        if not sections or section!=sections[-1][1]: sections.append([b,section])
        heavy=section=='drop'
        rising=section=='rise'
        if bar%8==0:
            air=filt(rng.normal(size=round(4*B*R)),5800,'highpass')
            put(b,air*np.exp(-np.arange(len(air))/R*3.1),.115,.2)
        if rising and bar%8==7:
            air=filt(rng.normal(size=round(3.55*B*R)),[750,6100],'bandpass')
            put(b,air*np.linspace(0,1,len(air))**2,.21)
        pad= [0,3 if chord==0 else 4,7]
        for j,interval in enumerate(pad):
            synth(b,root+interval+12,3.98,.081 if heavy else .12,'pad',(j-1)*.52)
        for i in range(4):
            at=b+i
            gap=(bar%8==7 and i==3) or (bar==bars-1 and i>0)
            has_kick=(heavy or rising or section=='outro' or (section=='intro' and i%2==0))
            if has_kick and not gap:
                roll=heavy and (bar%8==6 and i==3 or k==2 and bar%4==3 and i==2)
                strike('kick',at,punch,.92)
                if heavy or section=='outro':
                    put(at,bass(root,bar>=32),.93 if not roll else .45)
                if roll: strike('kick',at+.5,punch,.83)
            if i%2 and not gap: strike('snare',at,clap,.25)
            strike('hat',at+.5,hats,.16,.28)
            strike('hat',at,hats,.092,-.24)
            if heavy and (k==1 or bar%4==3): strike('hat',at+.75,hats,.09,-.45)
            if rising:
                steps=4 if bar%8==7 else 2 if bar%8>=6 else 1
                for j in range(steps):
                    if not gap: strike('snare',at+j/steps,clap,.15+.04*j)
            if gap and heavy:
                for j in range(3): strike('kick',at+j/4,punch[::2],.59-.08*j)
            if 8<=at<(bars-1)*4 and i%2==0:
                rng.integers([-2,0],[3,3])  # Preserve the noise seed of the original mix.
        # Each phrase has a different rhythm, timbre and answer at its cadence.
        pattern=[[0,1.5,2,3],[0,.5,1.5,2.5,3],[0,1,2.5,3.5]][k]
        if bar%2: pattern=[[0,1,2,2.5,3.5],[0,.75,1.5,2,3,3.5],[0,1.5,2,3]][k]
        if not heavy: pattern=[0,1.5,3]
        if bar%8==7: pattern=[0,.5,1,1.5,2]
        for j,offset in enumerate(pattern):
            if section=='outro' and j: break
            note=key+hook[((bar%8)*4+j)%32]
            duration=(pattern+[4])[j+1]-offset
            voice=['rave','acid','rave'][k] if heavy else 'bell'
            if heavy and bar%16>=12: voice=['bell','rave','acid'][k]
            if k==1 and voice=='acid': note-=12
            synth(b+offset,note+12,duration*.93,.29 if heavy else .245,voice)
            if heavy and bar>=32:
                synth(b+offset,note, duration*.79,.135,'rave',.23)
        if heavy and bar%8 in (2,3,6):
            for i,n in enumerate([0,7,12,15,12,7,12,19]):
                synth(b+i*.5,root+n+12,.39,.118,'bell',(-1)**i*.55)
    u = np.arange(length)/(B*R)%1
    music *= np.interp(u,[0,.04,.32,.6,.95,1],[.28,.26,.88,1,.9,.28])[:,None]
    mix=filt(drums+music,28,'highpass')
    mix[-R:]*=np.linspace(1,0,R)[:,None]
    mix=.925*np.tanh(mix*1.49)
    print(title,'seconds',round(length/R,2),'RMS dB',round(10*np.log10(np.mean(mix**2)),1),flush=True)
    encoder=lameenc.Encoder()
    encoder.set_bit_rate(192)
    encoder.set_channels(2)
    encoder.set_quality(2)
    encoder.set_in_sample_rate(R)
    (OUT/f'{k}.mp3').write_bytes(encoder.encode((mix*32767).astype('<i2').tobytes())+encoder.flush())
    samples = mix.mean(axis=1).astype('<f4')
    result = subprocess.run(['node', str(OUT.parent/'analysis.js'),str(R),str(bpm),str(bars*4)],
                            input=samples.tobytes(),capture_output=True,check=True)
    chart=dict(name=title,bpm=bpm,chart=json.loads(result.stdout))
    percussion = chart['chart']['percussion']
    for voice, events in hits.items():
        peak = max(events.values(), default=1)
        percussion[voice] = [[t, round(gain / peak, 3)] for t, gain in sorted(events.items())]
    (OUT/f'{k}.js').write_text('tracks.push('+json.dumps(chart)+')\n')

if __name__=='__main__':
    for i,track in enumerate(tracks): render(i,*track)
    import offline_audio
    offline_audio.build()
