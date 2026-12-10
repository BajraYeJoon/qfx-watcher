"""
What-if explainer scene: asteroid approaches Earth, impact ripple.
Headless render: blender -b --factory-startup -noaudio -P whatif_asteroid.py
Outputs frames to ./frames/ + captions are burned by ffmpeg/text objects are avoided for speed.
Scene: 9:16 vertical (YouTube Shorts / Reels), 24fps, frames 1-120 (5s).
Preview render: 360x640. Full render (GitHub Actions): 720x1280.
Env vars: RES_X, RES_Y, FRAME_END, OUTPUT_DIR
"""
import bpy, os, math

RES_X = int(os.environ.get("RES_X", "360"))
RES_Y = int(os.environ.get("RES_Y", "640"))
FRAME_END = int(os.environ.get("FRAME_END", "120"))
OUT = os.environ.get("OUTPUT_DIR", os.path.join(os.getcwd(), "frames"))
os.makedirs(OUT, exist_ok=True)

# clean factory scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
for coll in (bpy.data.meshes, bpy.data.cameras, bpy.data.lights):
    pass

def mat(name, color, rough=0.6, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    return m

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE_NEXT'
scene.render.resolution_x = RES_X
scene.render.resolution_y = RES_Y
scene.render.resolution_percentage = 100
scene.render.fps = 24
scene.frame_start = 1
scene.frame_end = FRAME_END
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = os.path.join(OUT, "frame_")
scene.render.film_transparent = False
try:
    scene.eevee.taa_render_samples = int(os.environ.get("SAMPLES", "32"))
except Exception:
    pass
# world: deep space blue-black
world = bpy.data.worlds.new("Space")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.004, 0.006, 0.02, 1.0)
world.node_tree.nodes["Background"].inputs[1].default_value = 1.0

# Earth (blue sphere)
bpy.ops.mesh.primitive_uv_sphere_add(radius=2.0, location=(0, 0, 0), segments=48, ring_count=24)
earth = bpy.context.object
earth.name = "Earth"
for p in earth.data.polygons:
    p.use_smooth = True
earth.data.materials.append(mat("EarthBlue", (0.05, 0.25, 0.85), 0.35))

# Asteroid (rocky brown-grey icosphere, slightly deformed look via scale)
bpy.ops.mesh.primitive_ico_sphere_add(radius=0.45, location=(6.0, -2.0, 3.2), subdivisions=3)
rock = bpy.context.object
rock.name = "Asteroid"
rock.scale = (1.25, 0.85, 1.0)
for p in rock.data.polygons:
    p.use_smooth = True
rock.data.materials.append(mat("Rock", (0.42, 0.32, 0.24), 0.95))

# Impact ripple ring (torus, scaled up + faded by scale pulse at impact frames)
bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.06, location=(0, 0, 0),
                                  major_segments=64, minor_segments=12)
ring = bpy.context.object
ring.name = "Shockwave"
ring.rotation_euler = (math.radians(78), math.radians(12), 0)
ring.data.materials.append(mat("Shock", (1.0, 0.45, 0.12), 0.2))
# emissive pop
sm = ring.data.materials[0]
bsdf = sm.node_tree.nodes["Principled BSDF"]
try:
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.35, 0.08, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 2.5
except Exception:
    pass

# Sun light
bpy.ops.object.light_add(type='SUN', location=(6, -4, 8))
sun = bpy.context.object
sun.data.energy = 4.0
sun.rotation_euler = (math.radians(55), 0, math.radians(35))

# Camera: vertical framing, slight push-in
bpy.ops.object.camera_add(location=(0, -11.5, 1.6))
cam = bpy.context.object
cam.rotation_euler = (math.radians(84), 0, 0)
cam.data.lens = 42
scene.camera = cam

# --- Animation ---
# Rock flies from start to Earth surface point near (1.4, 0.6, 1.2) by frame 78, then stops (embedded).
start = (6.0, -2.0, 3.2)
impact = (1.35, -1.15, 1.15)
rock.location = start
rock.keyframe_insert("location", frame=1)
rock.location = impact
rock.keyframe_insert("location", frame=78)
rock.location = impact
rock.keyframe_insert("location", frame=FRAME_END)
# rock tumble
rock.rotation_euler = (0, 0, 0)
rock.keyframe_insert("rotation_euler", frame=1)
rock.rotation_euler = (math.radians(300), math.radians(180), math.radians(90))
rock.keyframe_insert("rotation_euler", frame=78)

# Shockwave: hidden (scale 0.01) until impact, expands frames 78-105
ring.scale = (0.01, 0.01, 0.01)
ring.keyframe_insert("scale", frame=1)
ring.keyframe_insert("scale", frame=78)
ring.scale = (5.2, 5.2, 5.2)
ring.keyframe_insert("scale", frame=105)
ring.scale = (6.4, 6.4, 6.4)
ring.keyframe_insert("scale", frame=FRAME_END)

# Earth slow spin
earth.rotation_euler = (0, 0, 0)
earth.keyframe_insert("rotation_euler", frame=1)
earth.rotation_euler = (0, 0, math.radians(28))
earth.keyframe_insert("rotation_euler", frame=FRAME_END)

# Camera slow push-in
cam.location = (0, -12.5, 1.8)
cam.keyframe_insert("location", frame=1)
cam.location = (0, -10.8, 1.4)
cam.keyframe_insert("location", frame=78)
cam.location = (0, -10.2, 1.6)
cam.keyframe_insert("location", frame=FRAME_END)

print(f"SCENE OK frames=1-{FRAME_END} res={RES_X}x{RES_Y} out={OUT}")