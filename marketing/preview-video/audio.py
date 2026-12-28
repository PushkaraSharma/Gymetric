# Original music and effects for film.html (120 BPM, cuts on beats). usage: audio.py out.wav
import numpy as np,wave,sys
SR=48000;END=25;N=SR*END;rng=np.random.default_rng(7);M=np.zeros((N,2));X=np.zeros((N,2));K=np.zeros((N,2))
T=lambda d:np.arange(int(SR*d))/SR
def add(b,s,t,g=1.,pan=0.):
    i=int(t*SR)
    if i<N: n=min(len(s),N-i);b[i:i+n,0]+=s[:n]*g*np.cos((pan+1)*np.pi/4)*1.2;b[i:i+n,1]+=s[:n]*g*np.sin((pan+1)*np.pi/4)*1.2
def band(x,lo,hi):F=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/SR);F[(f<lo)|(f>hi)]=0;return np.fft.irfft(F,len(x))
hz=lambda m:440*2**((m-69)/12)
def pluck(m,d=.7):t=T(d);f=hz(m);return sum(np.sin(2*np.pi*f*k*t)*np.exp(-t*(5+4*k))/k**1.5 for k in range(1,7))*np.minimum(1,t/.004)
def pad(m,d):t=T(d);f=hz(m);return sum(np.sin(2*np.pi*f*(1+c)*t+c*900) for c in(-.003,0,.003))/3*np.minimum(1,t/.25)*np.minimum(1,(d-t)/.3)
def bass(m,d=.42):t=T(d);f=hz(m);return (np.sin(2*np.pi*f*t)+.35*np.sin(4*np.pi*f*t))*np.exp(-t*3.5)*np.minimum(1,t/.006)*np.minimum(1,(d-t)/.05)
def kick():t=T(.28);return np.sin(2*np.pi*(48*t+3.4*(1-np.exp(-t*34))))*np.exp(-t*13)
def clap():t=T(.18);return band(rng.normal(size=len(t)),1000,5200)*np.exp(-t*26)
def hat(d=.05):t=T(d);return band(rng.normal(size=len(t)),7000,15000)*np.exp(-t*70)
def whoosh(d=.5):t=T(d);return band(rng.normal(size=len(t)),500,5200)*np.sin(np.pi*t/d)**2.2
def popp(f=520):t=T(.1);return np.sin(2*np.pi*(f*t+f*4*t*t))*np.exp(-t*38)*np.minimum(1,t/.002)
def bell(m,d=.9):t=T(d);f=hz(m);return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*f*2.01*t)*np.exp(-t*6))*np.exp(-t*6)*np.minimum(1,t/.003)
def key():t=T(.03);return band(rng.normal(size=len(t)),1500,6000)*np.exp(-t*160)
CH=[(57,[69,72,76,79]),(53,[69,72,77,81]),(60,[67,72,76,79]),(55,[67,71,74,79])] # Am7 F C G, one bar (2 s) each
AR=[0,2,1,3,2,1,3,2]
for bar in range(13):
    b0=bar*2.;r,c=CH[bar%4]
    if bar==12:r,c=60,[72,76,79,84]
    for m in c[:3]:add(M,pad(m-12,min(2.1,END-b0)),b0,.05)
    for i in range(8):
        t=b0+i*.25
        if t<22.5:add(M,pluck(c[AR[i]]+(0 if i%2 else 0)),t,.13 if t>=2.5 else .09,-.35+.1*i)
        if t<22.5 and t>=.5:add(M,hat(),t+.125,.10,.3)
    for i,o in enumerate((0,.75,1.,1.5)):
        t=b0+o
        if 2.5<=t<22.5:add(M,bass(r-24+(12 if i==1 else 0)),t,.36)
    for o in(0,.5,1,1.5):
        t=b0+o
        if t>=2.5 and t<22.5 and not 18.5<=t<19.0:add(K,kick(),t,.62)
        if t>=2.5 and t<22.5 and o in(.5,1.5):add(K,clap(),t,.17,.05)
for i,m in enumerate((72,76,79,84)):add(M,pluck(m,1.8),22.5+i*.07,.17,-.3+.2*i)
add(M,bass(36,1.8),22.5,.36)
for t,g in((0,.2),(2.3,.22),(7.7,.22),(11.75,.22),(15.75,.2),(18.25,.18),(20.7,.24)):add(X,whoosh(),t,g*.8)
for t,f in((.45,420),(.72,500),(1.0,560),(1.26,640),(3.48,460),(3.62,540),(3.76,620),(9.05,480),(10.98,620),(13.75,480),(14.25,580)):add(X,popp(f),t,.24)
add(X,popp(300),4.3,.3);add(X,whoosh(.4),4.36,.3);add(X,whoosh(.5),5.6,.18)      # tap, invoice bursts out
for t in(6.24,6.48):add(X,popp(900),t,.13)
add(X,bell(84),6.72,.16);add(X,bell(88),6.82,.16)                                      # blue ticks
for i in range(12):add(X,key(),9.77+i*.05,.2)
add(X,popp(300),10.42,.28);add(X,whoosh(.35),10.5,.25);add(X,bell(86),11.25,.15)
add(X,bell(79),13.2,.16);add(X,bell(84),13.3,.16)
for a in(16.3,18.7):t=T(.45);add(X,np.sin(2*np.pi*(500*t+500*t*t))*np.sin(np.pi*t/.45),a,.05)
add(X,bell(83),16.75,.26);add(X,bell(88),16.87,.28)
t=T(.2);bz=sum(np.sin(2*np.pi*165*k*t)/k for k in(1,3,5))*np.minimum(1,t/.005)*np.minimum(1,(.2-t)/.02)
add(X,bz,19.15,.15);add(X,bz,19.4,.15);add(X,popp(130),19.17,.4)
add(X,bell(84,1.6),21.05,.2);add(X,bell(91,1.6),21.17,.14)
# short stereo echo on the plucks, music dips under the kick
e=np.zeros_like(M);
for d,g,s in((.375,.22,1),(.75,.10,0)):n=int(d*SR);e[n:]+=(M[:-n,::-1] if s else M[:-n])*g
M+=e;env=np.ones(N);o=int(.16*SR)
for i in range(5,45):n=int(i*.5*SR);env[n:n+o]=np.minimum(env[n:n+o],np.linspace(.62,1,o))
y=M*env[:,None]+K+X;y=np.tanh(y*1.15)/1.15;f=int(.7*SR);y[-f:]*=np.linspace(1,0,f)[:,None]**1.3;y*=.8/abs(y).max()
w=wave.open(sys.argv[1],'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((y*32767).astype('<i2').tobytes())
