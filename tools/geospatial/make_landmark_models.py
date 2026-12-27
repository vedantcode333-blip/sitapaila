import trimesh, numpy as np, os
OUT = "apps/client/public/assets/landmarks"
os.makedirs(OUT, exist_ok=True)

# Swayambhunath: dome, harmika, spire with discs
dome = trimesh.creation.icosphere(radius=10, subdivisions=4)
dome.apply_translation([0, 8.5/2, 0])
dome.vertices[:,1] = np.where(dome.vertices[:,1] < 0, 0, dome.vertices[:,1])
base = trimesh.creation.cylinder(radius=12, height=2, sections=24)
base.apply_translation([0, 1, 0])
harmika = trimesh.creation.box(extents=[6,5,6])
harmika.apply_translation([0, 8.5+2.5, 0])
spire = trimesh.creation.cone(radius=0.5, height=12, sections=12)
spire.apply_translation([0, 8.5+5+6, 0])
# discs
discs = []
for i in range(4):
    d = trimesh.creation.cylinder(radius=2.5 - i*0.4, height=0.4, sections=16)
    d.apply_translation([0, 8.5+5+ (i*2.5), 0])
    discs.append(d)
mesh = trimesh.util.concatenate([base, dome, harmika, spire] + discs)
mesh.export(os.path.join(OUT, "swayambhunath.glb"))

# Buddha Park: three statues on pedestals
parts = []
for i, h in enumerate([19.5, 20.0, 19.5]):
    ped = trimesh.creation.box(extents=[6, 2, 6])
    ped.apply_translation([(i-1)*18, 1, 0])
    parts.append(ped)
    cyl = trimesh.creation.cylinder(radius=2.5, height=h, sections=16)
    cyl.apply_translation([(i-1)*18, 2 + h/2, 0])
    parts.append(cyl)
    head = trimesh.creation.icosphere(radius=1.8, subdivisions=2)
    head.apply_translation([(i-1)*18, 2 + h + 1.8, 0])
    parts.append(head)
trimesh.util.concatenate(parts).export(os.path.join(OUT, "buddha_park.glb"))

# White Gumba: three buildings with roofs and spires
parts = []
for i in range(3):
    b = trimesh.creation.box(extents=[18,14,12])
    b.apply_translation([(i-1)*22, 7, 0])
    parts.append(b)
    roof = trimesh.creation.cone(radius=13, height=6, sections=4)
    roof.apply_translation([(i-1)*22, 14+3, 0])
    parts.append(roof)
roof2 = trimesh.creation.cone(radius=12, height=6, sections=4)
roof2.apply_translation([0, 14+3, 0])
parts.append(roof2)
trimesh.util.concatenate(parts).export(os.path.join(OUT, "white_gumba.glb"))

# Padma Colony: grid of houses with roofs
parts = []
for r in range(3):
    for c in range(4):
        h = trimesh.creation.box(extents=[8,6,7])
        h.apply_translation([(c-1.5)*12, 3, (r-1)*12])
        parts.append(h)
        roof = trimesh.creation.cone(radius=5.5, height=3, sections=4)
        roof.apply_translation([(c-1.5)*12, 6+1.5, (r-1)*12])
        parts.append(roof)
trimesh.util.concatenate(parts).export(os.path.join(OUT, "padma_colony.glb"))
print("done")
