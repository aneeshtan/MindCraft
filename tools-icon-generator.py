import zlib, struct
N, SCALE = 64, 16
px=[[None]*N for _ in range(N)]
def put(x,y,c):
    x,y=int(round(x)),int(round(y))
    if 0<=x<N and 0<=y<N: px[y][x]=c
def fill_poly(pts,c):
    ys=[p[1] for p in pts]
    for y in range(int(min(ys)),int(max(ys))+1):
        xs=[]
        for i in range(len(pts)):
            x1,y1=pts[i]; x2,y2=pts[(i+1)%len(pts)]
            if (y1<=y<y2) or (y2<=y<y1): xs.append(x1+(y-y1)*(x2-x1)/(y2-y1))
        xs.sort()
        for i in range(0,len(xs)-1,2):
            for x in range(int(round(xs[i])),int(round(xs[i+1]))+1): put(x,y,c)
def line(p1,p2,c,t=1):
    (x1,y1),(x2,y2)=p1,p2
    n=int(max(abs(x2-x1),abs(y2-y1))*3)+1
    for i in range(n+1):
        x=x1+(x2-x1)*i/n; y=y1+(y2-y1)*i/n
        for dx in range(t):
            for dy in range(t): put(x+dx,y+dy,c)

BG=(0x4F,0xB3,0xF0)
TOP=(0xF6,0xD0,0x8A); LEFT=(0xC4,0x8B,0x42); RIGHT=(0xE0,0xAC,0x62); EDGE=(0x53,0x33,0x12)
GOLD=(0xFF,0xD8,0x3D); GOLD_SH=(0xE8,0x9A,0x1E); OUT=(0x2B,0x1A,0x06)
for y in range(N):
    for x in range(N): px[y][x]=BG

cx,cy,r=32,34,23
fill_poly([(cx,cy-r),(cx+r,cy-r/2),(cx,cy),(cx-r,cy-r/2)],TOP)
fill_poly([(cx-r,cy-r/2),(cx,cy),(cx,cy+r),(cx-r,cy+r/2)],LEFT)
fill_poly([(cx,cy),(cx+r,cy-r/2),(cx+r,cy+r/2),(cx,cy+r)],RIGHT)
for a,b in ([(cx,cy-r),(cx+r,cy-r/2)],[(cx+r,cy-r/2),(cx+r,cy+r/2)],
            [(cx+r,cy+r/2),(cx,cy+r)],[(cx,cy+r),(cx-r,cy+r/2)],
            [(cx-r,cy+r/2),(cx-r,cy-r/2)],[(cx-r,cy-r/2),(cx,cy-r)],
            [(cx,cy),(cx,cy+r)],[(cx-r,cy-r/2),(cx,cy)],[(cx,cy),(cx+r,cy-r/2)]):
    line(a,b,EDGE,1)

# bold pixel W laid flat across the cube face, like the original icon's W
def drawW(ox,oy,w,h,col,t):
    p=[(ox,oy),(ox+w*0.25,oy+h),(ox+w*0.5,oy+h*0.42),(ox+w*0.75,oy+h),(ox+w,oy)]
    for i in range(len(p)-1): line(p[i],p[i+1],col,t)

drawW(13,22,38,22,OUT,5)      # outline
drawW(13,21,38,22,GOLD_SH,4)  # shadow
drawW(13,20,38,22,GOLD,3)     # face

for (sx,sy) in [(54,12),(58,16),(6,44),(10,48)]:
    for dx,dy in [(0,0),(1,0),(-1,0),(0,1),(0,-1)]: put(sx+dx,sy+dy,(0xFF,0xFF,0xFF))

W=N*SCALE; raw=bytearray()
for y in range(N):
    for _ in range(SCALE):
        raw.append(0)
        for x in range(N):
            r_,g_,b_=px[y][x]; raw+=bytes([r_,g_,b_])*SCALE
def chunk(t,d): return struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d)&0xffffffff)
open("AppIcon-proposal.png","wb").write(b"\x89PNG\r\n\x1a\n"
 +chunk(b"IHDR",struct.pack(">IIBBBBB",W,W,8,2,0,0,0))
 +chunk(b"IDAT",zlib.compress(bytes(raw),9))+chunk(b"IEND",b""))
print("ok")
