# faster.py in.wav out.wav 1.25 : speeds speech up without raising its pitch (overlapping slices, each slid to line up with the last)
import wave,array,sys,math
f=wave.open(sys.argv[1]);R=f.getframerate();ch=f.getnchannels();x=array.array('h',f.readframes(f.getnframes()))[::ch];k=float(sys.argv[3])
N=R*30//1000;H=N//2;seek=R*8//1000;win=[.5-.5*math.cos(2*math.pi*i/N) for i in range(N)];out=[0.0]*(int(len(x)/k)+2*N);at=0;pos=0
while True:
    want=int(pos*k)
    if want+N+seek>=len(x): break
    if pos:
        ref=x[at+H:at+H+H:4];best=None
        for d in range(max(-seek,-want),seek+1,3):
            c=x[want+d:want+d+H:4];s=sum(a*b for a,b in zip(ref,c))/math.sqrt(sum(b*b for b in c)+1)
            if best is None or s>best[0]: best=(s,d)
        at=want+best[1]
    else: at=want
    for i in range(N): out[pos+i]+=x[at+i]*win[i]
    pos+=H
o=wave.open(sys.argv[2],'wb');o.setnchannels(1);o.setsampwidth(2);o.setframerate(R);o.writeframes(array.array('h',[max(-32767,min(32767,int(v))) for v in out[:pos+H]]));o.close()
print(round(len(x)/R,2),'s ->',round((pos+H)/R,2),'s')
