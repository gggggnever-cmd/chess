"""Renders the chess pieces from the 3D model. See art/README.md.

Needs: pip install bpy (Blender as a Python module) and ABeautifulGame.glb.
Run: python3 art/render.py <ABeautifulGame.glb> <outdir> [size] [samples]
"""
import bpy, math, sys, os, mathutils
glb,out=sys.argv[1:3]; size,samples=[int(a) for a in (sys.argv[3:5]+[256,64][len(sys.argv)-3:])][:2]; elev=22
variants=['w','b','wr','wy','br','by']; pieces=list('kqbnrp')
os.makedirs(out,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
D=bpy.data; sc=bpy.context.scene
src={'k':['King_W'],'q':['Queen_W'],'r':['Castle_W1'],'b':['Bishop_W1'],'n':['Knight_W1'],'p':['Pawn_Body_W1','Pawn_Top_W1']}
# squash the tall slender set so pieces fill a square board cell
H={'k':1.41,'q':1.28,'b':1.22,'n':1.32,'r':1.12,'p':1.14}     # target height in units
W={'k':1.06,'q':1.06,'b':1.0,'n':1.26,'r':1.1,'p':1.0}         # target width
objs={}
for k,names in src.items():
    parts=[D.objects[n] for n in names]
    bpy.context.view_layer.update()
    ms=[]
    for o in parts:
        me=o.data.copy(); me.transform(o.matrix_world); ms.append(me)
    bpy.ops.object.select_all(action='DESELECT')
    new=[]
    for me in ms:
        no=D.objects.new('P_'+k,me); sc.collection.objects.link(no); new.append(no)
    if len(new)>1:
        for n in new: n.select_set(True)
        bpy.context.view_layer.objects.active=new[0]; bpy.ops.object.join()
    o=new[0]; me=o.data
    xs=[v.co for v in me.vertices]
    lo=[min(c[i] for c in xs) for i in range(3)]; hi=[max(c[i] for c in xs) for i in range(3)]
    rx=max(hi[0]-lo[0],hi[1]-lo[1]) if k!='n' else hi[1]-lo[1]
    s=W[k]/rx; sz=H[k]/(hi[2]-lo[2])
    M=mathutils.Matrix.Diagonal((s,s,sz,1))@mathutils.Matrix.Translation((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2]))
    me.transform(M)
    if k=='n': me.transform(mathutils.Matrix.Rotation(math.radians(60),4,'Z'))
    g={'k':.72,'q':.74,'b':.70,'p':.66,'r':.92}.get(k)
    if g:        # fuller stems and heads: narrow radii grow, the foot stays
        R=W[k]/2
        for v in me.vertices:
            if k=='k' and v.co.z>1.238: continue   # leave the cross alone
            r=math.hypot(v.co.x,v.co.y)
            if r>1e-5: f=(min(r/R,1))**(g-1); f=min(f,2.2); v.co.x*=f; v.co.y*=f
    if k=='k':   # a plain, taller cross in place of the model's, so the king reads at phone size
        import bmesh
        bm=bmesh.new(); bm.from_mesh(me)
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>1.238],context='VERTS')
        bmesh.ops.create_uvsphere(bm,u_segments=40,v_segments=20,radius=1,matrix=mathutils.Matrix.Translation((0,0,1.17))@mathutils.Matrix.Diagonal((.2,.2,.09,1)))
        for dims,z in (((.125,.12,.36),1.330),((.37,.115,.125),1.362)):
            r=bmesh.ops.create_cube(bm,size=1,matrix=mathutils.Matrix.Translation((0,0,z))@mathutils.Matrix.Diagonal((*dims,1)))
            bmesh.ops.bevel(bm,geom=list({e for v in r['verts'] for e in v.link_edges}),offset=.022,segments=3,affect='EDGES',profile=.5)
        bm.to_mesh(me); bm.free()
    if k=='q':   # wider, taller crown points
        for v in me.vertices:
            t=max(0,(v.co.z/H[k]-.80)/.20); r=math.hypot(v.co.x,v.co.y)
            if t>0: v.co.x*=1+.22*t; v.co.y*=1+.22*t
            if t>.35 and r>.24: v.co.z+=.10*(t-.35)/.65
    if k=='b': me.transform(mathutils.Matrix.Rotation(math.radians(90),4,'Z'))
    for p in me.polygons: p.use_smooth=True
    objs[k]=o; o.hide_render=True
for o in list(D.objects):
    if not o.name.startswith('P_'): D.objects.remove(o,do_unlink=True)
def mat(name,body,base,rough,coat,cut,sss=0,wood=0,metal=0):
    m=D.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value=rough; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.08
    b.inputs['Metallic'].default_value=metal
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.12,.08,.05); b.inputs['Subsurface Scale'].default_value=.3
    geo=nt.nodes.new('ShaderNodeNewGeometry'); sep=nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Position'],sep.inputs[0])
    mix=nt.nodes.new('ShaderNodeMix'); mix.data_type='RGBA'
    gt=nt.nodes.new('ShaderNodeMath'); gt.operation='GREATER_THAN'; gt.inputs[1].default_value=cut
    nt.links.new(sep.outputs['Z'],gt.inputs[0]); nt.links.new(gt.outputs[0],mix.inputs['Factor'])
    mix.inputs['A'].default_value=(*base,1); mix.inputs['B'].default_value=(*body,1)
    col=mix.outputs['Result']
    if wood:
        tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(5,5,.55)
        no=nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=3.2; no.inputs['Detail'].default_value=7; no.inputs['Distortion'].default_value=.6
        nt.links.new(tc.outputs['Object'],mp.inputs[0]); nt.links.new(mp.outputs[0],no.inputs['Vector'])
        r=nt.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value=.3; r.inputs['From Max'].default_value=.7; r.inputs['To Min'].default_value=1-wood; r.inputs['To Max'].default_value=1+wood*.4
        nt.links.new(no.outputs[0],r.inputs[0])
        mul=nt.nodes.new('ShaderNodeVectorMath'); mul.operation='SCALE'; nt.links.new(col,mul.inputs[0]); nt.links.new(r.outputs[0],mul.inputs['Scale']); col=mul.outputs[0]
    nt.links.new(col,b.inputs['Base Color'])
    return m
IV=(.93,.84,.68); EB=(.012,.008,.006)
C=.24
mats={'w':mat('w',IV,IV,.34,.5,-9,.12,.07),'b':mat('b',EB,EB,.24,.45,-9,0,.5),
 'wr':mat('wr',(.72,.012,.008),IV,.28,.7,C),'wy':mat('wy',(1.0,.60,.012),IV,.28,.7,C),
 'br':mat('br',(.66,.010,.007),EB,.26,.8,C),'by':mat('by',(1.0,.58,.012),EB,.26,.8,C)}
def area(loc,size,power,col=(1,1,1)):
    l=D.lights.new('a','AREA'); l.energy=power; l.size=size; l.color=col; o=D.objects.new('a',l); sc.collection.objects.link(o); o.location=loc
    o.rotation_euler=(mathutils.Vector((0,0,.7))-mathutils.Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
area((-3.2,-3.4,4.6),2.6,215,(1,.97,.92)); area((3.6,-1.5,2.2),2.2,50,(.9,.95,1)); area((1.6,3.2,3.6),1.6,190); area((-3,2.4,2.4),1.2,80)
bpy.ops.mesh.primitive_plane_add(size=6); pl=bpy.context.object; pl.is_shadow_catcher=True
w=D.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.8,.86,1); w.node_tree.nodes['Background'].inputs[1].default_value=.30
cam=D.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=1.70; co=D.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
e=math.radians(elev); d=10
# frame: the board cell's middle sits a little above the foot of the piece
ctr=mathutils.Vector((0,0,.655))
co.location=ctr+mathutils.Vector((0,-d*math.cos(e),d*math.sin(e))); co.rotation_euler=(math.pi/2-e,0,0)
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=samples; cy.use_denoising=True; cy.max_bounces=5
sc.render.film_transparent=True; sc.render.resolution_x=sc.render.resolution_y=size; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
sc.view_settings.view_transform='Standard'; sc.view_settings.exposure=0
sc.render.use_persistent_data=True
for k in pieces:
    o=objs[k]; o.hide_render=False
    for v in variants:
        o.data.materials.clear(); o.data.materials.append(mats[v])
        o.data.polygons.foreach_set('material_index',[0]*len(o.data.polygons))
        sc.render.filepath=f'{out}/{v}_{k}.png'; bpy.ops.render.render(write_still=True)
    o.hide_render=True
