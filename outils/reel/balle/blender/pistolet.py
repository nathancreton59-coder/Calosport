# Pistolet générique (aucune marque), unités = dm. Canon vers +X, haut +Z. Origine = haut de la poignée.
from base import *
import bmesh
def boite(nom,t,p,m,bis=.02,rot=(0,0,0),parent=None,pts=None):
    """boîte à arêtes arrondies ; pts = profil (x,z) extrudé en largeur"""
    b=bmesh.new()
    if pts:
        v=[b.verts.new((x,-t/2,z)) for x,z in pts];f=b.faces.new(v);r=bmesh.ops.extrude_face_region(b,geom=[f]);bmesh.ops.translate(b,verts=[x for x in r["geom"] if isinstance(x,bmesh.types.BMVert)],vec=(0,t,0));bmesh.ops.recalc_face_normals(b,faces=b.faces)
    else:bmesh.ops.create_cube(b,size=1);bmesh.ops.scale(b,verts=b.verts,vec=t)
    k=bpy.data.meshes.new(nom);b.to_mesh(k);b.free();k.materials.append(m);o=lien(bpy.data.objects.new(nom,k));o.location=p;o.rotation_euler=rot;o.parent=parent
    if bis:q=o.modifiers.new("b","BEVEL");q.width=bis;q.segments=3;q.limit_method="ANGLE";q.harden_normals=True;k.polygons.foreach_set("use_smooth",[True]*len(k.polygons))
    return o
def tube(nom,r,l,p,m,parent=None,r2=0):
    n=40;v=[];f=[];P=[(0,r),(l,r)]+([(l,r2),(0.05,r2)] if r2 else [])
    for x,q in P:v+=[(x,q*math.cos(a),q*math.sin(a)) for a in np.linspace(0,TAU,n,endpoint=False)]
    for j in range(len(P)-1):f+=[(j*n+i,(j+1)*n+i,(j+1)*n+(i+1)%n,j*n+(i+1)%n) for i in range(n)]
    f+=[tuple(range(n-1,-1,-1)),tuple(range((len(P)-1)*n,len(P)*n))];o=maille(nom,v,f,m,True);o.location=p;o.parent=parent;o.modifiers.new("e","EDGE_SPLIT");return o
def metal(n,c,r):
    N=Noeuds(n);co=N.n("ShaderNodeTexCoord").outputs["Object"];q=N.n("ShaderNodeTexNoise",{"Vector":co,"Scale":7,"Detail":6}).outputs["Fac"];g=N.n("ShaderNodeTexNoise",{"Vector":N.n("ShaderNodeMapping",{"Vector":co,"Scale":(4,60,160)}).outputs[0],"Scale":2}).outputs["Fac"]
    ed=N.n("ShaderNodeNewGeometry").outputs["Pointiness"];u=N.math("MULTIPLY",N.math("SUBTRACT",ed,.53),9,cl=True);x=N.n("ShaderNodeMix",data_type="RGBA");N.t.links.new(u,x.inputs[0]);x.inputs[6].default_value=rgb(c);x.inputs[7].default_value=rgb("#9AA6B4")
    return N.surf(N.n("ShaderNodeBsdfPrincipled",{"Base Color":x.outputs[2],"Metallic":1,"Roughness":N.math("ADD",r,N.math("MULTIPLY",q,.18)),"Normal":N.n("ShaderNodeBump",{"Strength":.05,"Distance":.005,"Height":g}).outputs[0]}).outputs[0])
def polymere():
    N=Noeuds("Poly");co=N.n("ShaderNodeTexCoord").outputs["Object"];v=N.n("ShaderNodeTexVoronoi",{"Vector":co,"Scale":55}).outputs["Distance"];return N.surf(N.n("ShaderNodeBsdfPrincipled",{"Base Color":rgb("#1B1E22"),"Roughness":.55,"Normal":N.n("ShaderNodeBump",{"Strength":.35,"Distance":.008,"Height":v}).outputs[0]}).outputs[0])
def pistolet():
    G=lien(bpy.data.objects.new("Pistolet",None));C=lien(bpy.data.objects.new("Culasse",None));C.parent=G;a=metal("Acier","#4B5563",.24);n=metal("Canon","#AAB4C0",.16);p=polymere();z=pbr("Trou","#050607",.7)
    boite("corps",.27,(0,0,0),p,.018,parent=G,pts=[(-.42,.02),(-.47,.14),(-.40,.22),(1.38,.22),(1.38,.06),(1.30,.02),(.62,.02),(.58,-.02),(.24,-.03),(.10,-1.02),(-.42,-1.10),(-.36,-.45),(-.30,-.16)])
    boite("char",.24,(0,0,0),a,.02,parent=G,pts=[(.13,-1.00),(.13,-1.09),(-.44,-1.19),(-.44,-1.09)])
    for i in range(7):boite("strie",(.018,.285,.045),(.155-i*.0001+.012*(-i),0,-.2-.1*i),p,.006,parent=G)
    boite("glissiere",.255,(0,0,0),a,.028,parent=C,pts=[(-.50,.235),(-.50,.50),(-.46,.545),(1.36,.545),(1.41,.49),(1.41,.235)])
    for i in range(7):
        for y in(-.128,.128):
            boite("striure",(.024,.012,.235),(-.42+.055*i,y,.385),z,.003,(0,.12,0),C);
            if i<5:boite("striure2",(.024,.012,.2),(1.02+.055*i,y,.375),z,.003,(0,.12,0),C)
    boite("fenetre",(.36,.02,.15),(.42,-.123,.455),z,.004,parent=C);boite("fenetre2",(.36,.14,.02),(.42,-.065,.543),z,.004,parent=C);boite("culot",(.33,.05,.10),(.42,-.095,.455),n,.01,parent=C)
    boite("mire",(.05,.16,.05),(-.40,0,.57),z,.006,parent=C);boite("encoche",(.06,.045,.04),(-.40,0,.585),pbr("v","#3BFF8C",.5),.002,parent=C);boite("guidon",(.07,.035,.055),(1.30,0,.57),z,.005,parent=C)
    tube("canon",.085,1.44,(-.02,0,.43),n,G,.045);tube("ressort",.05,1.38,(0,0,.29),n,G,.02);tube("ame",.046,.5,(.935,0,.43),z,G)
    k=bpy.data.curves.new("pontet","CURVE");k.dimensions="3D";k.bevel_depth=.032;k.bevel_resolution=4;s=k.splines.new("BEZIER");P=[(.22,-.06),(.30,-.34),(.52,-.38),(.70,-.27),(.74,.03)];s.bezier_points.add(len(P)-1)
    for b,(x,y) in zip(s.bezier_points,P):b.co=(x,0,y);b.handle_left_type=b.handle_right_type="AUTO"
    k.materials.append(p);o=lien(bpy.data.objects.new("pontet",k));o.parent=G;o.scale=(1,1.6,1)
    boite("detente",.06,(0,0,0),a,.012,parent=G,pts=[(.44,.02),(.50,.02),(.47,-.10),(.49,-.24),(.44,-.25),(.41,-.10)]);boite("verrou",(.16,.02,.05),(.28,-.14,.17),a,.008,parent=G)
    return G,C
