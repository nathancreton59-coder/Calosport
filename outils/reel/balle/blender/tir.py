# Prise à deux mains : place l'arme, puis calcule bras, mains et doigts pour qu'ils l'entourent.
from homme import *
from pistolet import *
def tenir(H,G,recul=0.,ang=.42,tete=(0,0),pos=(0,0,0),resp=0.,centre=(4.9,0,5.1)):
    """la personne regarde vers +X ; recul 0→1 : l'arme monte et recule, les bras suivent"""
    a=ang-.20*recul;p=np.asarray(pos)+np.array(centre)+np.array([-.45*recul,0,.25*recul+resp]);G.rotation_euler=(0,a,0);G.location=p
    R=np.array(Euler((0,a,0)).to_matrix());W=lambda x:p+R@np.asarray(x,float);D=lambda x:R@np.asarray(x,float);r=math.radians
    md=dict(R=(D((1,.10,-.10)),D((-.12,1,0))),L=(D((1,-.42,-.28)),D((-.25,-1,.12))))
    H.pose(lacet=math.pi/2,pos=pos,bras=dict(R=(W((-1.00,-.16,-.30)),W((-3,-3.2,-3))),L=(W((-.98,.42,-.42)),W((-3,3.2,-3)))),mains=md,
      doigts=dict(R=[[(-.15),.25,.2],[.10,.75,.45],[1.15,1.25,.7],[1.2,1.25,.7],[1.25,1.25,.7]],L=[[-.1,.15,.1],[.95,1.15,.6],[1.0,1.15,.6],[1.05,1.15,.6],[1.1,1.15,.6]]),
      vise={"upperleg01.R":("lowerleg01.R",(-.10,-.16,-1)),"lowerleg01.R":("foot.R",(-.22,-.03,-1)),"upperleg01.L":("lowerleg01.L",(.26,.14,-1)),"lowerleg01.L":("foot.L",(-.08,.05,-1)),"foot.R":("toe2-1.R",(1,-.35,-.13)),"foot.L":("toe2-1.L",(1,.15,-.13))},
      tour={"spine03":((1,0,0),.05),"neck01":((1,0,0),.10+tete[0]),"head":((1,0,0),.14+tete[0])})
    return p
