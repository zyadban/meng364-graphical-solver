# Independent reference solver: planar bodies (x,y,th), pin / pin-in-slot / driver constraints,
# velocities and accelerations from the constraint Jacobian, forces from Lagrange multipliers.
import numpy as np, json
from math import *
d2=pi/180
def P(r,a): return np.array([r*cos(a*d2),r*sin(a*d2)])
def cc(p,rp,q,rq,side):   # circle-circle, side=+1 left of p->q
    p,q=map(np.array,(p,q));d=np.linalg.norm(q-p);a=(rp**2-rq**2+d*d)/(2*d);h=sqrt(rp**2-a*a)
    u=(q-p)/d;return p+a*u+side*h*np.array([-u[1],u[0]])
def cl(p,r,y,side): return np.array([p[0]+side*sqrt(r*r-(y-p[1])**2),y])
class M:
    def __init__(s): s.b={};s.c=[];s.names=[];s.load={}
    def body(s,n,*pts): # pts[0] is origin; global coords at pose
        s.b[n]=(len(s.b),np.array(pts[0],float),0.)
    def loc(s,n,p): return np.array(p,float)-s.b[n][1]
    def g(s,n,l,q):
        if n=='g': return l
        i=3*s.b[n][0];c,S=cos(q[i+2]),sin(q[i+2]);return q[i:i+2]+np.array([c*l[0]-S*l[1],S*l[0]+c*l[1]])
    def L(s,n,p): return np.array(p,float) if n=='g' else s.loc(n,p)
    def pin(s,a,b,p,nm):
        A,B=s.L(a,p),s.L(b,p);s.c.append(lambda q,t:s.g(a,A,q)-s.g(b,B,q));s.names+=[nm+'x',nm+'y']
    def slot(s,a,p,b,u,nm): # point p of a slides on body b along u
        A,B=s.L(a,p),s.L(b,p);u=np.array(u,float)/np.linalg.norm(u);n=np.array([-u[1],u[0]])
        def f(q,t):
            e=s.g(a,A,q)-s.g(b,B,q);nn=n
            if b!='g': k=q[3*s.b[b][0]+2];nn=np.array([cos(k)*n[0]-sin(k)*n[1],sin(k)*n[0]+cos(k)*n[1]])
            return np.array([e@nn])
        s.c.append(f);s.names+=[nm]
    def noturn(s,a): s.c.append(lambda q,t:np.array([q[3*s.b[a][0]+2]]));s.names+=['rot']
    def drive(s,a,w,al=0): s.c.append(lambda q,t:np.array([q[3*s.b[a][0]+2]-w*t-al*t*t/2]));s.names+=['T']
    def drivep(s,a,p,u,v,ac=0):
        A=s.L(a,p);u=np.array(u,float);p0=np.array(p,float);s.c.append(lambda q,t:np.array([(s.g(a,A,q)-p0)@u-v*t-ac*t*t/2]));s.names+=['F']
    def Phi(s,q,t): return np.concatenate([f(q,t) for f in s.c])
    def solve(s):
        n=3*len(s.b);q=np.zeros(n)
        for i,o,_ in s.b.values(): q[3*i:3*i+2]=o
        s.q=q;J=np.zeros((len(s.names),n));assert len(s.names)==n,(len(s.names),n)
        for k in range(n):
            e=np.zeros(n);h=1e-6;e[k]=h;J[:,k]=(s.Phi(q+e,0)-s.Phi(q-e,0))/(2*h)
        s.J=J
        h=1e-6;ft=(s.Phi(q,h)-s.Phi(q,-h))/(2*h);s.v=np.linalg.solve(J,-ft)
        H=1e-3/max(1,abs(s.v).max());H=max(H,2e-6)
        f=lambda t:s.Phi(q+s.v*t,t)
        s.a=np.linalg.solve(J,-(f(H)-2*f(0)+f(-H))/H**2);return s
    def w(s,n): return s.v[3*s.b[n][0]+2]
    def al(s,n): return s.a[3*s.b[n][0]+2]
    def vel(s,n,p):
        i=3*s.b[n][0];l=s.loc(n,p);w=s.w(n);return s.v[i:i+2]+w*np.array([-l[1],l[0]])
    def acc(s,n,p):
        i=3*s.b[n][0];l=s.loc(n,p);return s.a[i:i+2]+s.al(n)*np.array([-l[1],l[0]])-s.w(n)**2*l
    def force(s,n,p,F,Mz=0):
        i=3*s.b[n][0];Q=s.load.setdefault('Q',np.zeros(3*len(s.b)));l=s.loc(n,p);Q[i:i+2]+=F;Q[i+2]+=l[0]*F[1]-l[1]*F[0]+Mz
    def react(s): # J^T R + Q = 0 ; R = generalized force by the constraint on first body
        R=np.linalg.solve(s.J.T,-s.load['Q']);return dict(zip(s.names,R))
m=lambda v:float(np.hypot(*v)); ang=lambda v:float(degrees(atan2(v[1],v[0]))%360)
def W(x): return f"{abs(x):.4f} {'CCW' if x>0 else 'CW'}"
def V(v): return f"{m(v):.4f} @ {ang(v):.2f}"
def out(k,**d): print(k,'|',' ; '.join(f'{a}={b}' for a,b in d.items())); R[k]=d
R={}
def fourbar(O,A,B,C,w,al=0):
    s=M();s.body('2',O);s.body('3',A);s.body('4',C);s.pin('2','g',O,'O');s.pin('2','3',A,'A');s.pin('3','4',B,'B');s.pin('4','g',C,'C');s.drive('2',w,al);return s
O=np.zeros(2)
# ---- CH3
A=P(.3,60);C=np.array([.6,0])
for k,r,al in(('Ch3 Ex1',.45,0),('Ch3 Ex10-11',.36,-30)):
    B=cc(A,.36,C,r,1);s=fourbar(O,A,B,C,-10,al).solve()
    out(k,vA=V(s.vel('2',A)),vB=V(s.vel('3',B)),vBA=V(s.vel('3',B)-s.vel('3',A)),w3=W(s.w('3')),w4=W(s.w('4')),aA=V(s.acc('2',A)),aB=V(s.acc('3',B)),al3=W(s.al('3')),al4=W(s.al('4')))
def sc(O,A,B,w,al=0,u=(1,0)):
    s=M();s.body('2',O);s.body('3',A);s.pin('2','g',O,'O');s.pin('2','3',A,'A');s.slot('3',B,'g',u,'N');s.drive('2',w,al);return s
A=P(.15,135);B=cl(A,.6,0,-1);D=(A+B)/2;s=sc(O,A,B,-10*pi).solve()
out('Ch3 Ex2/12',vA=V(s.vel('2',A)),vB=V(s.vel('3',B)),vD=V(s.vel('3',D)),w3=W(s.w('3')),aA=V(s.acc('2',A)),aB=V(s.acc('3',B)),aD=V(s.acc('3',D)),al3=W(s.al('3')))
A=P(3,60);D=np.array([8.,0]);B=cc(A,6,D,6,1);C=cc(A,4,B,6,1);s=fourbar(O,A,B,D,-pi).solve()
out('Ch3 Ex3/13',vB=V(s.vel('3',B)),vC=V(s.vel('3',C)),w3=W(s.w('3')),w4=W(s.w('4')),aB=V(s.acc('3',B)),aC=V(s.acc('3',C)),al3=W(s.al('3')),al4=W(s.al('4')))
Oo=np.array([105.,360]);C=O
for r2 in(180,150):
    A=Oo+P(r2,45);B=cc(C,240,A,360,-1);D=cl(B,540,0,1);s=fourbar(Oo,A,B,C,6*pi,50);s.body('5',B);s.pin('4','5',B,'B2');s.slot('5',D,'g',(1,0),'N');s.solve()
    out(f'Ch3 Ex4 r2={r2}',B=B.round(2),vB=V(s.vel('3',B)),vBA=V(s.vel('3',B)-s.vel('3',A)),vD=V(s.vel('5',D)),w3=W(s.w('3')),w4=W(s.w('4')),w5=W(s.w('5')),aD=V(s.acc('5',D)),al3=W(s.al('3')),al4=W(s.al('4')),al5=W(s.al('5')))
A=P(.15,210);D=np.array([-.5,.2]);C=cc(D,.5,A,.45,1);B=A+(C-A)*55/45;E=cl(B,.35,.55,-1)
s=M();s.body('2',O);s.body('3',A);s.body('4',D);s.body('5',B);s.pin('2','g',O,'O');s.pin('2','3',A,'A');s.pin('3','4',C,'C');s.pin('4','g',D,'D');s.pin('3','5',B,'B');s.slot('5',E,'g',(1,0),'N');s.drive('2',5*pi);s.solve()
out('Ch3 Ex5',vA=V(s.vel('2',A)),vC=V(s.vel('3',C)),vB=V(s.vel('3',B)),vE=V(s.vel('5',E)),wAB=W(s.w('3')),wCD=W(s.w('4')),wBE=W(s.w('5')),aE=V(s.acc('5',E)))
A=P(4,60);C=cl(A,10,-3,1);s=sc(O,A,C,2).solve();out('Ch3 Ex6',vC=V(s.vel('3',C)),w3=W(s.w('3')),aC=V(s.acc('3',C)),al3=W(s.al('3')))
A=P(150,145);s=M();s.body('2',O);s.body('4',A);s.pin('2','g',O,'O');s.slot('2',A,'4',(0,1),'N');s.slot('4',A,'g',(1,0),'G');s.noturn('4');s.drive('2',4);s.solve()
out('Ch3 Ex7',v4=V(s.vel('4',A)),vrel=V(s.vel('2',A)-s.vel('4',A)),a4=V(s.acc('4',A)))
def inv(O,A,Q,w,al): # crank O-A, slotted link pivots Q
    s=M();s.body('2',O);s.body('3',Q);s.pin('2','g',O,'O');s.pin('3','g',Q,'Q');s.slot('2',A,'3',A-Q,'N');s.drive('2',w,al);return s
B=np.array([30*sin(51*d2),-30*cos(51*d2)]);Q=np.array([30.,-50])
for w,al in((-5,10),(5,-10)):
    s=inv(O,B,Q,w,al).solve();u=(B-Q)/m(B-Q);D=Q+60*u;vr=s.vel('2',B)-s.vel('3',B);cor=2*s.w('3')*np.array([-vr[1],vr[0]])
    out(f'Ch3 Ex8/14 w={w}',rAC=round(m(B-Q),4),vC=V(s.vel('3',B)),vrel=V(vr),vD=V(s.vel('3',D)),w3=W(s.w('3')),cor=V(cor),arel=V(s.acc('2',B)-s.acc('3',B)-cor),aC=V(s.acc('3',B)),aD=V(s.acc('3',D)),al3=W(s.al('3')))
A=P(4,30);Q=np.array([0,-6.]);u=(A-Q)/m(A-Q);C=Q+12*u;D=cl(C,7,6,-1);s=inv(O,A,Q,3,0);s.body('5',C);s.pin('3','5',C,'C');s.slot('5',D,'g',(1,0),'N2');s.solve();vr=s.vel('2',A)-s.vel('3',A)
out('Ch3 Ex9',rBA=round(m(A-Q),4),vA3=V(s.vel('3',A)),vrel=V(vr),vC=V(s.vel('3',C)),vD=V(s.vel('5',D)),w3=W(s.w('3')),w5=W(s.w('5')),cor=round(2*abs(s.w('3'))*m(vr),4),aD=V(s.acc('5',D)),al3=W(s.al('3')),al5=W(s.al('5')))
A=P(60,50);C=cl(A,140,-35,1);B=A+(C-A)*60/140;D=cl(B,140,85,1)
s=M();s.body('2',O);s.body('3',A);s.body('4',D);s.pin('2','g',O,'O');s.pin('2','3',A,'A');s.slot('3',C,'g',(1,0),'N');s.pin('4','g',D,'D');s.slot('4',B,'3',C-A,'S');s.drivep('3',C,(1,0),30,-2);s.solve();vr=s.vel('4',B)-s.vel('3',B);cor=2*s.w('3')*np.array([-vr[1],vr[0]])
out('Ch3 Ex15',vA=V(s.vel('2',A)),vB=V(s.vel('4',B)),vrel=V(vr),wOA=W(s.w('2')),wAC=W(s.w('3')),wBD=W(s.w('4')),cor=V(cor),arel=V(s.acc('4',B)-s.acc('3',B)-cor),aA=V(s.acc('2',A)),aB=V(s.acc('4',B)),alOA=W(s.al('2')),alAC=W(s.al('3')),alBD=W(s.al('4')))
A=P(2,45);D=np.array([-8.,0]);u=P(1,190);b=A@u;B=u*(b+sqrt(b*b-4+49));C=cc(A,5,B,4,-1)
s=M();s.body('2',O);s.body('3',A);s.body('4',D);s.pin('2','g',O,'O');s.pin('2','3',A,'A');s.slot('3',B,'g',u,'N');s.pin('4','g',D,'D');s.slot('3',C,'4',C-D,'S');s.drive('2',-20,100);s.solve();E=D+8*(C-D)/m(C-D);vr=s.vel('3',C)-s.vel('4',C);cor=2*s.w('4')*np.array([-vr[1],vr[0]])
out('Ch3 Ex16',C=C.round(3),rCD=round(m(C-D),4),vB=V(s.vel('3',B)),vC4=V(s.vel('4',C)),vrel=V(vr),vE=V(s.vel('4',E)),wBA=W(s.w('3')),wDE=W(s.w('4')),cor=V(cor),arel=V(s.acc('3',C)-s.acc('4',C)-cor),aB=V(s.acc('3',B)),aE=V(s.acc('4',E)),alBA=W(s.al('3')),alDE=W(s.al('4')))
Q=np.array([-6.,-4]);A=P(5,120);s=inv(O,A,Q,5,0).solve();out('Quiz3',r3=round(m(A-Q),3),th3=round(ang(A-Q),3),w3=W(s.w('3')),rdot=round(float((s.vel('2',A)-s.vel('3',A))@(A-Q)/m(A-Q)),3))
B=np.array([2.,0]);C=np.array([2.,-2]);w=8/(2*sqrt(2));s=sc(O,B,C,-w,-10,(1,-1)).solve();out('Quiz4',w2=W(s.w('2')),w3=W(s.w('3')),vC=V(s.vel('3',C)),al3=W(s.al('3')),aC=V(s.acc('3',C)))
# ---- CH4   joint reaction = force ON first-named body
def rr(s,*n):
    r=s.react();o={}
    for k in n: o[k]=V((r[k+'x'],r[k+'y'])) if k+'x' in r else round(float(r[k]),5)
    return o
for a,bb,p in((4,6,5),(5,8,7)):
    A=P(a,45);B=cl(A,bb,0,1);s=sc(O,A,B,1).solve();s.force('3',B,np.array([-p,0]));out(f'Ch4 Ex1 P={p} left',d=round(m(A)*abs(sin(atan2(A[1],A[0])-atan2((B-A)[1],(B-A)[0]))),4),**rr(s,'A','N','T'))
B=O;A=np.array([-3,1.5]);C=np.array([-4.5,-1]);s=M();s.body('2',B);s.body('3',A);s.pin('2','g',B,'F12');s.pin('3','2',A,'F23');s.slot('3',C,'g',(0,1),'F14');s.drivep('3',C,(0,1),1);s.solve();s.force('2',np.array([-8,2.]),np.array([0,-5.]));out('Ch4 Ex2',**rr(s,'F12','F23','F14','F'))
A=P(6,135);O4=np.array([8.,0]);B=cc(A,18,O4,12,1);Qp=O4+(B-O4)*5/12;s=fourbar(O,A,B,O4,1).solve();s.force('4',Qp,P(120,220));out('Ch4 Ex3',**rr(s,'O','A','B','C','T'))
C=O;A=np.array([3.,-1.5]);u=P(1,112);b=A@u;B=u*(b+sqrt(b*b-A@A+4.8**2));D=3.5*u;E=cl(D,5.5,0,-1)
s=M();s.body('2',A);s.body('3',C);s.body('5',D);s.pin('2','g',A,'F12');s.pin('3','g',C,'F13');s.slot('2',B,'3',u,'F32');s.pin('5','3',D,'F35');s.slot('5',E,'g',(1,0),'F16');s.drivep('5',E,(1,0),1);s.solve()
i=3*s.b['2'][0];s.load['Q']=np.zeros(9);s.load['Q'][i+2]=-500;out('Ch4 Ex4 T=500CW',CB=round(m(B),3),**rr(s,'F12','F13','F32','F35','F16','F'))
A=P(75,-30);O4=np.array([400.,0]);C=cc(A,300,O4,200,1);B=cc(A,200,C,150,-1);s=fourbar(O,A,C,O4,1).solve();s.force('3',C,np.array([1800.,0]));s.force('3',B,P(500,135));out('Ch4 Ex5',Bpos=B.round(1),**rr(s,'O','A','B','C','T'))
B=P(50,45);E=np.array([150.,0]);D=cc(B,80,E,50,-1);C=cc(B,50,D,40,1);G=np.array([150,C[1]+sqrt(8100-(150-C[0])**2)])
s=M();s.body('2',O);s.body('3',B);s.body('4',E);s.body('5',C);s.pin('2','g',O,'F12');s.pin('3','2',B,'F23');s.pin('3','4',D,'F43');s.pin('4','g',E,'F14');s.pin('3','5',C,'F53');s.slot('5',G,'g',(0,1),'F16');s.drivep('5',G,(0,1),1);s.solve();s.load['Q']=np.zeros(12);s.load['Q'][2]=-60000;out('Ch4 Ex6',**rr(s,'F12','F23','F43','F53','F16','F'))
A=P(5,150);B=cl(A,7,0,-1);D=B+[0,3];u=(A-B)/7;e=B-D;b=-(e@u);rts=[b+k*sqrt(b*b-e@e+3.5**2) for k in(1,-1)]
for x in rts:
    C=B+x*u
    if not 0<x<7: print('Ex7 root',x);continue
    s=M();s.body('2',O);s.body('3',A);s.body('4',D);s.pin('2','g',O,'F12');s.pin('2','3',A,'F32');s.slot('3',B,'g',(1,0),'F13');s.pin('4','g',D,'F14');s.slot('4',C,'3',u,'F34');s.drive('4',1);s.solve();s.force('2',P(3,150),-P(2.4,250),+1.5);out(f'Ch4 Ex7 BC={x:.3f}',**rr(s,'F12','F32','F13','F14','F34','T'))
def ex8(E):
    B=P(150,50);D=cl(B,350,-80,1);E=np.array([E if E else D[0]+60,-30.]);u=(D-B)/350;e=B-E;b=-(e@u)
    for k in(1,-1):
        x=b+k*sqrt(b*b-e@e+260**2)
        if not 0<x<350: continue
        C=B+x*u;s=M();s.body('2',O);s.body('3',B);s.body('6',E);s.pin('2','g',O,'F12');s.pin('2','3',B,'F32');s.slot('3',D,'g',(1,0),'F14');s.pin('6','g',E,'F16');s.slot('6',C,'3',u,'F36');s.drive('2',1);s.solve();s.force('6',(C+E)/2,-P(40,253),-2280);r=s.react();F=np.array([r['F32x'],r['F32y']])
        out(f'Ch4 Ex8/10 Ex={E[0]:.1f} Dx={D[0]:.1f} BC={x:.1f}',d=round(abs(r['T'])/m(F),3),**rr(s,'F12','F32','F14','F16','F36','T'))
ex8(450);ex8(None);ex8(460)
A=P(.1,122);D=np.array([-.34,0]);C=cc(D,.2,A,.27,1);G=cc(C,.12,A,.18,-1);s=fourbar(O,A,C,D,-180).solve();a=s.acc('3',G);s.force('3',G,-5*a,-.34*s.al('3'))
out('Ch4 Ex9',vC=V(s.vel('3',C)),w3=W(s.w('3')),w4=W(s.w('4')),al3=W(s.al('3')),al4=W(s.al('4')),aB=V(s.acc('2',A)),aG=V(a),vG=V(s.vel('3',G)),h=.34*abs(s.al('3'))/5/m(a),**rr(s,'O','A','B','C','T'))
Gm=cc(C,.11,A,.18,-1);out('M2 Model (C at 110,180)',vC=V(s.vel('3',Gm)),vD=V(s.vel('3',C)),aC=V(s.acc('3',Gm)),atD=V(s.al('4')*np.array([-(C-D)[1],(C-D)[0]])))
A=P(.3,45);B=cl(A,.6,0,1);tot=0
s=sc(O,A,B,-50,10).solve();G3=(A+B)/2;out('Ch4 Ex11 kin',w3=W(s.w('3')),al3=W(s.al('3')),aG2=V(s.acc('2',A/2)),aG3=V(s.acc('3',G3)),aG4=V(s.acc('3',B)))
for nm,L in(('P',[('3',B,np.array([-5000.,0]),0)]),('m4',[('3',B,-30*s.acc('3',B),0)]),('m3',[('3',G3,-10*s.acc('3',G3),-.3*s.al('3'))]),('m2',[('2',A/2,-6*s.acc('2',A/2),-.045*10)])):
    s.load={}
    for l in L: s.force(*l)
    r=rr(s,'O','A','N','T');tot+=r['T'];out('Ch4 Ex11 '+nm,**r)
out('Ch4 Ex11 total',T=W(tot))
B=P(60,115);E=np.array([100.,0]);C=cc(B,220,E,150,1);D=cc(C,120,E,120,1)
def rot(v,a): c,S=cos(a*d2),sin(a*d2);return np.array([c*v[0]-S*v[1],S*v[0]+c*v[1]])
G3=B+rot((C-B)/220*90,30);G4=E+rot((C-E)/150*90,-36);k=1e-3
s=fourbar(O,B*k,C*k,E*k,48).solve();tot=0
for nm,L in(('P',[('4',D*k,np.array([0,-800.]),0)]),('m3',[('3',G3*k,-1.5*s.acc('3',G3*k),-.012*s.al('3'))]),('m4',[('4',G4*k,-5*s.acc('4',G4*k),-.054*s.al('4'))])):
    s.load={}
    for l in L: s.force(*l)
    r=rr(s,'O','A','B','C','T');tot+=r['T'];out('Ch4 Ex12 '+nm,**r)
out('Ch4 Ex12 total',D=D.round(1),w3=W(s.w('3')),w4=W(s.w('4')),al3=W(s.al('3')),al4=W(s.al('4')),aG3=V(s.acc('3',G3*k)),aG4=V(s.acc('4',G4*k)),T=W(tot))
json.dump({k:{a:(b if isinstance(b,(str,float,int)) else [float(x) for x in b]) for a,b in v.items()} for k,v in R.items()},open('golden_values.json','w'),indent=1)
