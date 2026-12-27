import trimesh, numpy as np, os
OUT = "apps/client/public/assets/landmarks"
os.makedirs(OUT, exist_ok=True)

# Swayambhunath: dome (diam 20m, height 8.5m), harmika (5m), spire (12m)
dome = trimesh.creation.icosphere(radius=10, subdivisions=3)
dome.apply_translation([0, 8.5/2, 0])
# scale sphere to hemisphere-ish: flatten
dome.vertices[:,1] = np.where(dome.vertices[:,1] < 0, 0, dome.vertices[:,1])
harmika = trimesh.creation.box(extents=[6,5,6])
harmika.apply_translation([0, 8.5+2.5, 0])
spire = trimesh.creation.cone(radius=0.5, height=12, sections=12)
spire.apply_translation([0, 8.5+5+6, 0])
mesh = trimesh.util.concatenate([dome, harmika, spire])
mesh.export(os.path.join(OUT, "swayambhunath.glb"))

# Buddha Park: three statues (cylinders) heights 20, 19.5, 19.5
parts = []
for i, h in enumerate([19.5, 20.0, 19.5]):
    cyl = trimesh.creation.cylinder(radius=2.5, height=h, sections=16)
    cyl.apply_translation([(i-1)*18, h/2, 0])
    parts.append(cyl)
trimesh.util.concatenate(parts).export(os.path.join(OUT, "buddha_park.glb"))

# White Gumba: three white boxes
parts = []
for i in range(3):
    b = trimesh.creation.box(extents=[18,14,12])
    b.apply_translation([(i-1)*22, 7, 0])
    parts.append(b)
roof = trimesh.creation.cone(radius=12, height=6, sections=4)
roof.apply_translation([0, 14+3, 0])
parts.append(roof)
trimesh.util.concatenate(parts).export(os.path.join(OUT, "white_gumba.glb"))

# Padma Colony: grid of small houses
parts = []
for r in range(3):
    for c in range(4):
        h = trimesh.creation.box(extents=[8,6,7])
        h.apply_translation([(c-1.5)*12, 3, (r-1)*12])
        parts.append(h)
trimesh.util.concatenate(parts).export(os.path.join(OUT, "padma_colony.glb"))
print("done")
