"""Generate the original studio scene. Run export.py separately after editing."""
import bpy
import math
from mathutils import Vector, Matrix
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.view_settings.view_transform = 'Standard'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.render.resolution_x, scene.render.resolution_y = 1680, 690
scene.world = bpy.data.worlds.new("Ice")
scene.world.color = (.40, .65, .82)

def paint(name, rgb, luminous=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    c = [((int(rgb[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)] + [1]
    m.diffuse_color = c
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = c
    shader.inputs['Roughness'].default_value = .64
    if luminous:
        shader.inputs['Emission Color'].default_value = c
        shader.inputs['Emission Strength'].default_value = 1
    return m

red = paint('Vermilion','ea072c')
dark = paint('Carbon','14182a')
ice = paint('Porcelain','e6f8ff')
fire = paint('Signal','ff163d',True)
white = paint('Optic','ffffff',True)
ticks = paint('Indices','14182a',True)

# Model dimensions are expressed in the game's Y-up frame.
def xyz(x,y,z):
    return (x,-z,y)

def root(name, pos=(0,0,0)):
    global collection
    collection = bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    return pivot(None,name,pos)

def pivot(p,name,pos=(0,0,0)):
    g = bpy.data.objects.new(name,None)
    collection.objects.link(g)
    g.empty_display_size = .043
    g.parent = p
    g.location = xyz(*pos)
    return g

def part(p,name,material,verts,faces):
    data = bpy.data.meshes.new(name)
    data.from_pydata([xyz(*v) for v in verts],[],faces)
    data.update()
    o = bpy.data.objects.new(name,data)
    collection.objects.link(o)
    o.parent = p
    data.materials.append(material)
    return o

def loft(p,name,mat,rings,n=8):
    # Sections from bottom to top, described by height, radii and fore/aft offset.
    verts,faces = [],[tuple(range(n))]
    for j,(y,w,d,z) in enumerate(rings):
        for i in range(n):
            a = (i+.5)*math.tau/n
            verts.append((math.cos(a)*w,y,z+math.sin(a)*d))
            if j:
                k,m = j*n+i,j*n+(i+1)%n
                faces.append((k-n,k,m,m-n))
    faces.append(tuple(reversed(range(len(verts)-n,len(verts)))))
    return part(p,name,mat,verts,faces)

def block(p,name,mat,pos,dims,bevel=0):
    x,y,z = dims
    verts = [(a*x/2,b*y/2,c*z/2) for a,b,c in
             [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
    o = part(p,name,mat,verts,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    o.location = xyz(*pos)
    if bevel:
        mod = o.modifiers.new('Single chamfer','BEVEL')
        mod.width = bevel
        mod.segments = 1
    return o

def gem(p,name,mat,pos,scale):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1)
    o = bpy.context.object
    for c in list(o.users_collection):
        c.objects.unlink(o)
    collection.objects.link(o)
    o.name = name
    o.parent = p
    o.location = xyz(*pos)
    o.scale = (scale[0],scale[2],scale[1])
    o.data.materials.append(mat)
    return o

runner = root('Runner')
waist = pivot(runner,'waist',(0,1.04,0))
gem(waist,'Pelvis',red,(0,0,0),(.187,.134,.138))
body = pivot(waist,'trunk')
loft(body,'Abdomen',dark,[(-.06,.132,.089,0),(.14,.126,.096,0),(.29,.156,.118,0)])
loft(body,'Breastplate',red,[(.146,.146,.11,0),(.363,.24,.155,0),(.482,.264,.17,0),(.535,.165,.112,-.018)])
block(body,'Pulse',fire,(0,.414,.153),(.021,.116,.016),.003)
loft(body,'Neck',dark,[(.49,.082,.08,0),(.615,.068,.07,.012)])
head = pivot(body,'head',(0,.696,.027))
loft(head,'Helmet',red,[(-.139,.079,.095,.025),(-.052,.137,.144,.012),(.073,.151,.164,0),(.154,.096,.095,-.012),(.172,.036,.048,-.02)])
loft(head,'Visor',dark,[(-.067,.095,.086,.07),(-.008,.146,.116,.071),(.045,.147,.10,.062)])
block(head,'Sight',white,(0,.002,.177),(.146,.012,.014),.003)
for s in [-1,1]:
    thigh = pivot(waist,'hip'+str(s),(s*.107,-.023,0))
    loft(thigh,'Thigh',red,[(-.47,.063,.07,0),(-.12,.102,.107,0),(-.035,.112,.105,0),(.025,.079,.08,0)])
    shin = pivot(thigh,'knee'+str(s),(0,-.47,0))
    gem(shin,'Kneecap',dark,(0,0,0),(.07,.08,.08))
    loft(shin,'Greave',red,[(-.452,.048,.052,0),(-.128,.087,.089,-.014),(-.021,.078,.084,0)])
    loft(shin,'Boot',red,[(-.533,.082,.145,.05),(-.486,.087,.164,.063),(-.407,.059,.069,.009)])
    arm = pivot(body,'arm'+str(s),(s*.229,.457,0))
    gem(arm,'Shoulder',red,(0,0,0),(.099,.106,.112))
    loft(arm,'Upper arm',red,[(-.315,.054,.058,0),(-.092,.078,.082,0),(0,.072,.077,0)])
    elbow = pivot(arm,'elbow'+str(s),(0,-.324,0))
    gem(elbow,'Elbow socket',dark,(0,0,0),(.058,.059,.059))
    loft(elbow,'Gauntlet',red,[(-.302,.045,.049,0),(-.095,.079,.072,.002),(-.022,.064,.067,0)])
    gem(elbow,'Glove',dark,(0,-.325,0),(.068,.095,.073))
    blade = pivot(elbow,'Blade mount '+str(s),(s*.05,-.27,0))
    blade.rotation_euler.x = .54
    loft(blade,'Edge',fire,[(-.49,.001,.001,0),(-.105,.046,.026,0),(0,.036,.019,0)],4)
    block(blade,'Guard',dark,(0,-.007,0),(.03,.044,.176),.008)

# Instrument weapons. The muzzle points down -Z in game space.
gold = paint('Brass','ffb326')
mint = paint('Resonance','19ffda',True)
steel = paint('Titanium','455575')
rose = paint('Overdrive','ff365e',True)

def barrel(parent,name,mat,profile,at=(0,0,0),side=0,n=24):
    """Turn a (z,radius) profile around the barrel or a side-mounted driver."""
    verts,faces=[],[]
    for j,(z,r) in enumerate(profile):
        for i in range(n):
            a=math.tau*i/n
            x,y=r*math.cos(a),r*math.sin(a)
            verts.append((side*z,y,-side*x) if side else (x,y,z))
            if j:
                k,m=j*n+i,j*n+(i+1)%n
                faces.append((k-n,m-n,m,k))
    faces.extend([tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))])
    o=part(parent,name,mat,verts,faces)
    o.location=xyz(*at)
    return o

def grip(p,trim):
    block(p,'Stock',dark,(0,-.106,.02),(.052,.185,.066),.012).rotation_euler.x=-.25
    block(p,'Heel',trim,(0,-.185,.04),(.056,.026,.072),.007)
    block(p,'Trigger',steel,(0,-.07,-.038),(.018,.049,.015),.004).rotation_euler.x=-.44
    block(p,'Guard',dark,(0,-.119,-.039),(.022,.016,.089),.004)
    block(p,'Bridge',trim,(0,-.084,-.08),(.022,.088,.016),.005).rotation_euler.x=.13

def driver(p,side,at,trim):
    def disc(mat,z,r):
        barrel(p,'Speaker',mat,[(z-.009,r),(z,r*.92)],at,side)
    disc(steel,.009,.054)
    disc(trim,.015,.046)
    disc(dark,.019,.04)
    disc(mint,.021,.029)
    disc(steel,.024,.024)
    disc(dark,.027,.016)

pistol=root('Pistol',(1.13,.53,0))
pistol.scale=(2.25,)*3
pistol.rotation_euler.z=math.radians(63)
grip(pistol,gold)
barrel(pistol,'Casing',gold,[(-.203,.082),(-.137,.069),(-.11,.059),(.022,.046),(.06,.029)])
barrel(pistol,'Gasket',dark,[(-.153,.073),(-.128,.074),(-.114,.062)])
barrel(pistol,'Coil',mint,[(-.139,.075),(-.13,.075)])
barrel(pistol,'Horn',gold,[(-.177,.043),(-.245,.107),(-.221,.105),(-.16,.065)])
barrel(pistol,'Mouth',dark,[(-.197,.02),(-.251,.095),(-.249,.108),(-.24,.112),(-.226,.112)])
barrel(pistol,'Rim',mint,[(-.235,.113),(-.229,.113)])
barrel(pistol,'Dome',mint,[(-.224,.013),(-.208,.034)])
barrel(pistol,'Tail',dark,[(.033,.043),(.06,.039),(.073,.03)])
barrel(pistol,'Meter',mint,[(.066,.036),(.073,.035)])
barrel(pistol,'Hub',steel,[(.073,.029),(.08,.02)])
for s in (-1,1):
    driver(pistol,s,(s*.05,-.012,-.083),gold)
    block(pistol,'Panel',ice,(s*.042,.006,-.013),(.017,.048,.095),.007)
    block(pistol,'Cable',mint,(s*.052,.006,-.013),(.006,.009,.081),.002)
block(pistol,'Rail',dark,(0,.055,-.052),(.037,.013,.126),.004)
for i in range(6):
    block(pistol,'VU',mint,(0,.062,-.095+i*.018),(.021,.004,.009))

fork=root('Fork',(2.19,.39,0))
fork.scale=(1.68,)*3
fork.rotation_euler.y=.28
loft(fork,'Handle',dark,[(-.168,.021,.021,0),(-.14,.029,.029,0),(.09,.023,.023,0),(.13,.04,.04,0)],12)
for i in range(7):
    y=-.13+.033*i
    loft(fork,'Rib',mint if i in (0,6) else steel,[(y,.03,.03,0),(y+.009,.03,.03,0)],12)
block(fork,'Yoke',gold,(0,.134,0),(.194,.068,.071),.016)
driver(fork,0,(0,.134,.033),gold)
for s in (-1,1):
    block(fork,'Prong',ice,(s*.075,.365,0),(.04,.44,.042),.008)
    block(fork,'Resonator',dark,(s*.075,.23,0),(.047,.14,.05),.006)
    block(fork,'Inlay',mint,(s*.075,.377,.022),(.012,.398,.009),.003)
    block(fork,'Tip',gold,(s*.075,.584,0),(.049,.052,.054),.007)
    block(fork,'Edge',mint,(s*.053,.431,0),(.008,.257,.032),.002)

sub=root('Sub',(1.17,1.27,0))
sub.scale=(2.0,)*3
sub.rotation_euler.z=math.radians(65)
grip(sub,rose)
barrel(sub,'Enclosure',dark,[(-.39,.102),(-.36,.129),(-.134,.129),(-.056,.087),(.053,.081),(.085,.062)],n=12)
barrel(sub,'Cone',steel,[(-.396,.099),(-.36,.12),(-.35,.112)])
barrel(sub,'Dust cap',rose,[(-.412,.029),(-.396,.051)])
for z in (-.35,-.273,-.196):
    barrel(sub,'Armor',ice,[(z,.126),(z+.01,.14),(z+.047,.14),(z+.057,.13)],n=12)
    barrel(sub,'Bass coil',rose,[(z+.06,.131),(z+.071,.131)],n=12)
for s in (-1,1):
    block(sub,'Rail',dark,(s*.112,0,-.24),(.088,.103,.293),.022)
    driver(sub,s,(s*.147,0,-.23),rose)
    block(sub,'Cannon shoulder',red,(s*.067,0,-.057),(.062,.111,.184),.019)
barrel(sub,'Rear speaker',steel,[(.05,.086),(.085,.073)])
barrel(sub,'Ring',rose,[(.085,.067),(.09,.067)])
barrel(sub,'Hub',dark,[(.09,.058),(.098,.053)])
for i,h in enumerate([2,4,3,6,2,4,3]):
    block(sub,'Equalizer',rose,((i-3)*.012,0,.099),(.007,h*.01,.004))
block(sub,'Saddle',dark,(0,.122,-.203),(.072,.045,.244),.01)
for i in range(4):
    block(sub,'Charge bar',rose,(0,.145,-.12-i*.04),(.051,.005,.015))

clock = root('Clock',(2.12,1.86,-1.05))
clock.scale = (.026,)*3
part(clock,'Face',fire,[(14*math.cos(i*math.tau/80),14*math.sin(i*math.tau/80),0) for i in range(80)],[tuple(range(80))])
for i in range(60):
    a=i*math.tau/60
    block(clock,'Index',white if i%5 else ticks,(15*math.sin(a),15*math.cos(a),.1),
          (.12,.8,.1) if i%5 else (.38,2,.1)).rotation_euler.y=a
hand = pivot(clock,'Seconds')
block(hand,'Sweep',white,(0,6,.12),(.27,12,.1))
block(clock,'Hour',white,(-3,3,.12),(.55,8.7,.1)).rotation_euler.y=-math.pi/4

# Variants keep the same pivot names in the web bundle.
amber = paint('Volt','ff940c')
violet = paint('Ultraviolet','8338ff')
cyan = paint('Arc','00eaff',True)
def variant(name,x,armor):
    obj = root(name,(x,0,0))
    joints = {}
    def duplicate(source,target):
        for part in source.children:
            if part.name.startswith('Blade mount'): continue
            copy = part.copy()
            collection.objects.link(copy)
            copy.parent=target
            if part.type=='EMPTY':
                copy['pivot']=part.name
                joints[part.name]=copy
            elif part.data.materials[0]==red:
                copy.data=part.data.copy()
                copy.data.materials[0]=armor
            duplicate(part,copy)
    duplicate(runner,obj)
    return joints

charger = variant('Charger',-1,amber)
shooter = variant('Shooter',-2,ice)
heavy = variant('Heavy',-3,dark)
drone = root('Drone',(-4.4,1.3,0))
gem(drone,'Hull',dark,(0,0,0),(.49,.39,.45))
gem(drone,'Iris',violet,(0,0,.235),(.314,.28,.266))
gem(drone,'Pupil',white,(0,0,.431),(.144,.12,.099))
for s in (-1,1):
    fin = gem(charger['head'],'Crest',dark,(s*.108,.16,-.107),(.046,.204,.059))
    fin.rotation_euler.x=-.64
    block(charger['arm'+str(s)],'Ram',amber,(s*.05,.01,.04),(.215,.195,.37),.055)
    block(charger['arm'+str(s)],'Ram tip',dark,(s*.05,.015,.216),(.164,.1,.041),.018)
    block(shooter['trunk'],'Battery',dark,(s*.178,.441,-.136),(.133,.51,.214),.033)
    block(shooter['trunk'],'Beacon',cyan,(s*.178,.69,-.136),(.104,.04,.16))
    block(heavy['arm'+str(s)],'Pauldron',dark,(s*.063,.017,0),(.315,.272,.449),.067)
    block(heavy['arm'+str(s)],'Rank',fire,(s*.075,.02,.224),(.175,.05,.01))
    block(heavy['elbow'+str(s)],'Piston',red,(0,-.224,0),(.221,.376,.212),.042)
    wing=block(drone,'Wing',violet,(s*.476,.05,0),(.328,.552,.223),.066)
    wing.rotation_euler.y=s*.48
    block(drone,'Thruster',dark,(s*.466,-.135,0),(.217,.341,.269),.04)
    block(drone,'Exhaust',cyan,(s*.466,-.313,0),(.145,.065,.187),.014)
block(shooter['trunk'],'Rail gun',dark,(.214,.38,.291),(.15,.146,.67),.034)
block(shooter['trunk'],'Muzzle',cyan,(.214,.38,.63),(.081,.081,.037))
block(shooter['trunk'],'Barrel',fire,(.214,.38,.654),(.04,.04,.02))
block(heavy['trunk'],'Chest plate',dark,(0,.38,.13),(.392,.328,.114),.051)
gem(heavy['trunk'],'Core',fire,(0,.38,.177),(.099,.123,.052))

studio = root('Studio')
block(studio,'Platform',ice,(0,-.055,0),(40,.11,40))
def point(o,target):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(-.2,-9,2.1))
scene.camera = bpy.context.object
point(scene.camera,(-1.18,0,1.05))
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=8.2
bpy.ops.object.light_add(type='AREA',location=(-3,-4,6))
key=bpy.context.object
key.data.energy=510
key.data.shape='DISK'
key.data.size=4
point(key,(0,0,1))
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.overlay.show_overlays=False
        space.shading.color_type='MATERIAL'
        space.region_3d.view_perspective='CAMERA'
scene.render.filepath='//showcase.png'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path(__file__).with_name('Second Shift.blend')))
