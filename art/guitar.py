"""Build Overdrive in an isolated scene, including its editable hardware.

Run in Blender's Python environment or via Blender MCP. The studio imports
the resulting collection. The origin sits at the grip for first-person swings.
"""
from pathlib import Path
import math
import sys
import bpy

folder = Path(__file__).resolve().parent
if str(folder) not in sys.path:
    sys.path.insert(0, str(folder))
from kit import Kit, material


def build(scene):
    g = Kit(scene, 'Guitar')
    p = g.root
    red = material('Lacquer', 'ec1138')
    wine = material('Wine', '830f31')
    black = material('Obsidian', '10162c')
    ice = material('Pearl', 'f4fcff')
    gold = material('Alloy', 'ffb32e', metal=.45)
    silver = material('Chrome', 'adc9db', metal=.7)
    blue = material('Accelerator', '16ffdf', True)
    glow = material('Hotwire', 'ff2145', True)

    # Offset, double-cutaway body. Two overlapping layers leave a blade-thin
    # luminous binding visible from the edge and the reverse of the instrument.
    outline = [(-.041,.409),(-.082,.418),(-.115,.394),(-.154,.298),
               (-.171,.305),(-.194,.421),(-.184,.489),(-.149,.553),
               (-.155,.592),(-.238,.694),(-.259,.769),(-.245,.82),
               (-.193,.861),(-.074,.89),(.058,.874),(.21,.813),
               (.255,.762),(.25,.693),(.195,.628),(.162,.568),
               (.165,.528),(.212,.462),(.227,.4),(.205,.335),
               (.193,.335),(.139,.402),(.094,.437),(.043,.424)]
    def cut(name, mat, shape, z, thickness, bevel=0):
        return g.plate(p,name,mat,shape,thickness,(0,0,z),bevel)
    cut('Back bevel',wine,outline,-.017,.053,.012)
    cut('Live binding',blue,outline,.012,.008,.002)
    cut('Candy shell',red,outline,.029,.03,.008)
    guard = [(-.047,.434),(-.092,.452),(-.147,.412),(-.131,.49),
             (-.094,.534),(-.105,.602),(-.202,.737),(-.096,.705),
             (.051,.724),(.128,.679),(.097,.646),(.088,.507),(.117,.45),(.044,.478)]
    cut('Pickguard',ice,guard,.046,.006,.0018)
    cut('Tail slash', black, [(-.193,.852),(-.076,.879),(.06,.861),(.202,.801),
                             (.232,.752),(.118,.795),(-.037,.797)], .0445,.002)
    cut('Tail live edge',blue,[(-.13,.856),(-.044,.841),(.16,.811),
                               (.105,.837),(-.04,.859)],.0465,.002)
    cut('Bass wing stripe',wine,[(-.237,.713),(-.237,.771),(-.207,.795),
                                 (-.165,.783),(-.189,.772),(-.197,.672)],.045,.002)
    cut('Treble wing stripe',black,[(.127,.618),(.189,.677),(.217,.741),
                                    (.175,.722),(.147,.687)],.045,.002)
    # Paired humbuckers, staggered poles and neck pocket.
    g.box(p,'Neck pocket',black,(0,.453,.046),(.099,.099,.014),.005)
    for y in (.525,.639):
        g.box(p,'Pickup bezel',gold,(0,y,.051),(.145,.065,.01),.003)
        g.box(p,'Humbucker',black,(0,y,.057),(.138,.058,.013),.004)
        g.box(p,'Coil gap',blue,(0,y,.064),(.118,.004,.002))
        for i in range(6):
            for d in (-1,1):
                g.dial(p,'Pole',silver,((i-2.5)*.014,y+d*.014,.064),.004,.003,8)
    g.box(p,'Hardtail',black,(0,.718,.054),(.133,.058,.021),.006)
    for i in range(6):
        g.box(p,'Saddle',gold,((i-2.5)*.014,.711+.002*(i%3),.065),(.011,.026,.008),.001)
    for i,(x,y) in enumerate(((.145,.746),(.11,.769),(.068,.78))):
        g.dial(p,'Volume washer',black,(x,y,.047),.021,.006)
        g.dial(p,'Volume knob',gold,(x,y,.059),.015,.022,10,.013)
        g.box(p,'Tick',black,(x,y-.006,.070),(.003,.01,.002),roll=i*.25)
    g.cable(p,'Tremolo',silver,[(-.05,.715,.061),(-.061,.709,.088),(-.136,.613,.091)],.004)
    g.post(p,'Arm cap',black,(-.136,.613,.091),(-.16,.582,.091),.007,8)
    for x,y in [(-.119,.47),(-.094,.609),(-.149,.697),(.071,.496),(.085,.687)]:
        g.dial(p,'Rivet',silver,(x,y,.05),.004,.003,8)
    # Painted lightning slash and a five-step LED meter on the opposite wing.
    cut('Bolt',ice,[(.196,.473),(.155,.526),(.173,.526),(.123,.592),
                    (.143,.542),(.126,.542)],.046,.003)
    for i,x in enumerate((-.176,-.157,-.138,-.119,-.1)):
        g.box(p,'EQ strip',blue if i<4 else gold,(x,.78-.005*i,.047),
              (.011,.011*(i+1),.004),roll=-.31)
    # Back plate is visible during the follow through.
    g.box(p,'Bridge cover',black,(.014,.672,-.044),(.166,.123,.007),.004)
    for i in range(4):
        g.box(p,'Vent',glow,((i-1.5)*.03,.674,-.048),(.011,.082,.003),roll=.19)

    cut('Maple neck',gold,[(-.034,-.205),(-.046,.45),(.046,.45),(.034,-.205)],.014,.05,.006)
    cut('Fretboard',black,[(-.034,-.207),(-.044,.468),(.044,.468),(.034,-.207)],.045,.016,.002)
    for s in (-1,1):
        g.post(p,'Neck rail',blue,(s*.033,-.2,.054),(s*.043,.454,.054),.0025,6)
    last = -.195
    for i in range(1,23):
        y = -.195 + .915*(1-2**(-i/12))
        g.box(p,'Fret',silver,(0,y,.055),(.066+.02*(y+.2)/.67,.003,.003))
        if i in (3,5,7,9,12,15,17,19,21):
            for x in ((-.019,.019) if i==12 else (0,)):
                g.box(p,'Diamond',blue,(x,(last+y)*.5,.054),(.012,.012,.001),roll=.785)
        last=y
    cut('Headstock',red,[(-.033,-.192),(-.059,-.236),(-.068,-.372),
                          (.052,-.311),(.061,-.237),(.034,-.192)],.021,.044,.006)
    cut('Head cap',black,[(-.026,-.215),(-.049,-.235),(-.06,-.355),
                         (.043,-.305),(.047,-.237),(.025,-.215)],.044,.004)
    for i in range(6):
        s = 1 if i>=3 else -1
        x,y=s*.039,-.24-.033*min(i,5-i)
        g.post(p,'Peg stem',silver,(x,y,.02),(s*.078,y,.02),.005)
        g.box(p,'Tuner key',gold,(s*.078,y,.02),(.014,.02,.025),.003)
        g.dial(p,'Tuner',gold,(x,y,.05),.011,.016,10)
        g.cable(p,'String',silver if i%2 else ice,[(x,y,.058),((i-2.5)*.010,-.197,.061),
                    ((i-2.5)*.014,.712,.069)],.00085+.00014*i,5)
    g.box(p,'Nut',ice,(0,-.198,.055),(.069,.008,.011))
    g.dial(p,'Strap button',gold,(-.05,.895,0),.012,.025,10)
    return g


def publish():
    scene=bpy.data.scenes.new('Overdrive')
    g=build(scene)
    scene.view_layers[0].update()
    bpy.data.libraries.write(str(folder/'guitar.blend'), {scene}, fake_user=True, compress=True)
    return {'scene':scene.name, 'root':g.root.name, 'parts':len(g.root.children_recursive),
            'vertices':sum(len(obj.data.vertices) for obj in g.collection.objects if obj.type=='MESH')}


if __name__ == '__main__':
    print(publish())
