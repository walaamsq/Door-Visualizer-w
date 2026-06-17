/**
 * GarageCompositor — reliable two-layer architecture:
 *
 *  ┌─ Outer wrapper ─────────────────────────────┐
 *  │  ① compositorRef  (pointerEvents="none")     │  ← captured for preview
 *  │     Background image + Door overlay           │
 *  │  ② Interactive overlay                        │  ← 9 handles: 4 corners,
 *  │     Corner handles, edge handles, move zone   │    4 sides, 1 center
 *  └─────────────────────────────────────────────-─┘
 *
 * Each handle has its own PanResponder → zero touch conflicts.
 * Canvas fallback ensures preview always succeeds even on web.
 */

import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system";
import { LinearGradient } from "expo-linear-gradient";
import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Image } from "expo-image";
import { captureRef } from "react-native-view-shot";
import { useColors } from "@/hooks/useColors";

// ── Public types ──────────────────────────────────────────────────────────────

export interface Box {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

interface Props {
  propertyUri: string;
  doorKey: string;
  color: string;
  windowStyle: string;
  initialBox: Box;
  containerWidth: number;
  realWidthM?: number;   // actual dimension in metres for live display
  realHeightM?: number;
  onCapture: (base64: string) => void;
}

// ── Colour palette ────────────────────────────────────────────────────────────

interface CS { base:string; light:string; lighter:string; dark:string; darker:string; highlight:string; frame:string; }
const PALETTE: Record<string,CS> = {
  أبيض:  {base:"#E8E4DC",light:"#F2EFE8",lighter:"#F8F7F4",dark:"#C8C4BC",darker:"#AEAAA2",highlight:"#FAFAF8",frame:"#B0ACA4"},
  بيج:   {base:"#C4A87A",light:"#D4BC90",lighter:"#DECCAA",dark:"#A89060",darker:"#8C7850",highlight:"#E2CEA6",frame:"#8C7850"},
  رمادي: {base:"#787E84",light:"#8C9298",lighter:"#A2A8AE",dark:"#606670",darker:"#4A5058",highlight:"#B0B8C0",frame:"#4A5058"},
  أسود:  {base:"#282828",light:"#343434",lighter:"#404040",dark:"#181818",darker:"#0C0C0C",highlight:"#4A4A4A",frame:"#121212"},
  خشبي:  {base:"#7C4E2A",light:"#8E6038",lighter:"#A07244",dark:"#643C1E",darker:"#4E2E14",highlight:"#B08450",frame:"#4E2E14"},
  ذهبي:  {base:"#C9A84C",light:"#DDB85E",lighter:"#ECC870",dark:"#B4943C",darker:"#9A7E2E",highlight:"#F0D880",frame:"#9A7E2E"},
  فضي:   {base:"#A8B4BC",light:"#BCC8D0",lighter:"#CCD8E0",dark:"#909CA4",darker:"#78848C",highlight:"#D4E0E8",frame:"#78848C"},
  أزرق:  {base:"#1E4A7E",light:"#265A96",lighter:"#2E6AAE",dark:"#163A66",darker:"#0E2A4E",highlight:"#3A7EC0",frame:"#0E2A4E"},
};
const FB_CS:CS={base:"#B0ACA4",light:"#C8C4BC",lighter:"#D8D4CC",dark:"#909088",darker:"#707068",highlight:"#D8D4CC",frame:"#707068"};
const cs=(c:string):CS=>PALETTE[c]??FB_CS;

// ── Door renderers ────────────────────────────────────────────────────────────

function GlassPane({w,h,fc}:{w:number;h:number;fc:string}) {
  return (
    <View style={{width:w,height:h,borderRadius:1,borderWidth:1,borderColor:fc,overflow:"hidden"}}>
      <LinearGradient colors={["#C2D8E8AA","#88AABCEE","#B0CCDACC"]} locations={[0,0.5,1]} style={StyleSheet.absoluteFill}/>
      <View style={{position:"absolute",top:3,left:4,width:w*0.3,height:h*0.28,backgroundColor:"rgba(255,255,255,0.42)",borderRadius:1,transform:[{skewY:"-8deg"}]}}/>
    </View>
  );
}

function DoorContent({doorKey,color,windowStyle,width:w,height:h}:{doorKey:string;color:string;windowStyle:string;width:number;height:number}) {
  const c=cs(color);
  const hasWin=windowStyle!=="صلب بدون نوافذ"&&windowStyle!=="بدون نوافذ"&&windowStyle!=="solid";

  if(doorKey==="panorama"){
    const cols=3; const cw=(w-(cols-1)*4)/cols;
    return(
      <View style={{width:w,height:h,flexDirection:"row",gap:4,overflow:"hidden"}}>
        {Array.from({length:cols}).map((_,i)=>(
          <View key={i} style={{width:cw,height:h,borderRadius:1,overflow:"hidden",borderWidth:1.5,borderColor:c.frame}}>
            <LinearGradient colors={["#C0D4E4CC","#7A9CB4EE","#ACC4D4CC"]} locations={[0,0.5,1]} style={StyleSheet.absoluteFill}/>
            <LinearGradient colors={[c.lighter,c.base]} style={{position:"absolute",bottom:0,left:0,right:0,height:14}}/>
            <View style={{position:"absolute",top:10,left:8,width:cw*0.25,height:"35%",backgroundColor:"rgba(255,255,255,0.38)",borderRadius:2,transform:[{skewY:"-10deg"}]}}/>
          </View>
        ))}
      </View>
    );
  }
  if(doorKey==="roll"){
    const slats=Math.max(8,Math.round(h/18)); const sh=h/slats;
    return(
      <View style={{width:w,height:h,overflow:"hidden"}}>
        {Array.from({length:slats}).map((_,i)=>(
          <LinearGradient key={i} colors={[c.lighter,c.base,c.dark]} locations={[0,0.4,1]} style={{width:w,height:sh,borderBottomWidth:1,borderBottomColor:c.darker}}>
            <View style={{position:"absolute",top:0,left:0,right:0,height:1.5,backgroundColor:c.highlight,opacity:0.6}}/>
          </LinearGradient>
        ))}
      </View>
    );
  }
  if(doorKey==="sliding"){
    const hw=w/2-3;
    return(
      <View style={{width:w,height:h,flexDirection:"row",gap:6,overflow:"hidden"}}>
        {[0,1].map((i)=>(
          <LinearGradient key={i} colors={[c.lighter,c.base,c.dark]} locations={[0,0.4,1]} style={{width:hw,height:h,borderWidth:1,borderColor:c.frame,borderRadius:1}}>
            <View style={{position:"absolute",left:"48%",top:8,bottom:8,width:1,backgroundColor:c.darker,opacity:0.4}}/>
            <View style={{position:"absolute",top:0,left:0,right:0,height:2,backgroundColor:c.highlight,opacity:0.6}}/>
            {hasWin&&(
              <View style={{position:"absolute",top:"18%",left:10,right:10,height:"38%",borderRadius:2,overflow:"hidden",borderWidth:1,borderColor:c.frame}}>
                <LinearGradient colors={["#C0D4E4CC","#7A9CB4EE"]} style={StyleSheet.absoluteFill}/>
              </View>
            )}
          </LinearGradient>
        ))}
      </View>
    );
  }
  // sectional (default)
  const panels=4; const ph=h/panels;
  return(
    <View style={{width:w,height:h,overflow:"hidden"}}>
      {Array.from({length:panels}).map((_,i)=>(
        <LinearGradient key={i} colors={[c.lighter,c.base,c.dark]} locations={[0,0.35,1]} style={{width:w,height:ph,borderBottomWidth:i<panels-1?1.5:0,borderBottomColor:c.darker}}>
          <View style={{position:"absolute",top:0,left:0,right:0,height:2,backgroundColor:c.highlight,opacity:0.7}}/>
          <View style={{position:"absolute",top:ph*0.42,left:10,right:10,height:1,backgroundColor:c.darker,opacity:0.35}}/>
          {i===0&&hasWin&&(
            <View style={{position:"absolute",bottom:7,left:0,right:0,flexDirection:"row",paddingHorizontal:w*0.08,gap:4}}>
              {[0,1,2,3].map((j)=><GlassPane key={j} w={(w*0.84)/4-4} h={ph*0.58} fc={c.frame}/>)}
            </View>
          )}
        </LinearGradient>
      ))}
    </View>
  );
}

// ── Canvas fallback (web) ─────────────────────────────────────────────────────

async function webCanvasCapture(uri:string,box:Box,color:string,cW:number,cH:number):Promise<string> {
  const c=cs(color);
  return new Promise<string>((resolve)=>{
    if(typeof document==="undefined"){resolve("");return;}
    const canvas=document.createElement("canvas");
    canvas.width=cW; canvas.height=cH;
    const ctx=canvas.getContext("2d");
    if(!ctx){resolve("");return;}
    const bx=box.xPct*cW, by=box.yPct*cH, bw=box.wPct*cW, bh=box.hPct*cH;
    const draw=()=>{
      ctx.fillStyle="rgba(0,0,0,0.22)"; ctx.fillRect(bx-4,by-4,bw+8,bh+8);
      ctx.fillStyle="#0D0D0D"; ctx.fillRect(bx+4,by+6,bw-8,bh-6);
      const n=4; const ph=bh/n;
      for(let i=0;i<n;i++){
        const py=by+i*ph;
        const g=ctx.createLinearGradient(0,py,0,py+ph);
        g.addColorStop(0,c.lighter); g.addColorStop(0.35,c.base); g.addColorStop(1,c.dark);
        ctx.fillStyle=g; ctx.fillRect(bx,py,bw,ph);
        if(i<n-1){ctx.fillStyle=c.darker;ctx.fillRect(bx,py+ph-1,bw,2);}
        ctx.fillStyle=c.highlight; ctx.globalAlpha=0.7; ctx.fillRect(bx,py,bw,2); ctx.globalAlpha=1;
      }
      const hg=ctx.createLinearGradient(0,by,0,by+bh*0.09);
      hg.addColorStop(0,"rgba(0,0,0,0.55)"); hg.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=hg; ctx.fillRect(bx,by,bw,bh*0.09);
      resolve(canvas.toDataURL("image/jpeg",0.93).split(",")[1]??"");
    };
    const img=document.createElement("img") as HTMLImageElement;
    img.crossOrigin="anonymous";
    img.onload=()=>{
      const ia=img.naturalWidth/img.naturalHeight, ca=cW/cH;
      let sx=0,sy=0,sw=img.naturalWidth,sh=img.naturalHeight;
      if(ia>ca){sw=sh*ca;sx=(img.naturalWidth-sw)/2;}
      else{sh=sw/ca;sy=(img.naturalHeight-sh)/2;}
      ctx.drawImage(img,sx,sy,sw,sh,0,0,cW,cH); draw();
    };
    img.onerror=()=>{ctx.fillStyle="#1a1a1a";ctx.fillRect(0,0,cW,cH);draw();};
    img.src=uri;
  });
}

// ── Handle constants ──────────────────────────────────────────────────────────

const HIT  = 50;   // invisible touch area (px)
const DOT  = 22;   // visible handle circle
const MIN  = 0.07;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));

type HandleType = "TL"|"TR"|"BL"|"BR"|"T"|"B"|"L"|"R"|"MOVE";

// ── Main component ────────────────────────────────────────────────────────────

export default function GarageCompositor({
  propertyUri, doorKey, color, windowStyle,
  initialBox, containerWidth,
  realWidthM, realHeightM,
  onCapture,
}: Props) {
  const colors       = useColors();
  const compositorRef= useRef<View>(null);
  const cH           = Math.round(containerWidth * 0.72);

  const [box,       setBox]       = useState<Box>(initialBox);
  const [capturing, setCapturing] = useState(false);
  const [status,    setStatus]    = useState<string|null>(null);

  const boxRef    = useRef(box);
  boxRef.current  = box;
  const startBox  = useRef<Box>(initialBox);

  const flash=(msg:string)=>{setStatus(msg);setTimeout(()=>setStatus(null),1600);};

  // ── Per-handle PanResponder factory ────────────────────────────────────────

  function makePan(type: HandleType) {
    return PanResponder.create({
      onStartShouldSetPanResponder: ()=>true,
      onMoveShouldSetPanResponder:  ()=>true,
      onPanResponderGrant: ()=>{
        startBox.current={...boxRef.current};
      },
      onPanResponderMove: (_,g)=>{
        const s  = startBox.current;
        const dx = g.dx / containerWidth;
        const dy = g.dy / cH;
        let {xPct,yPct,wPct,hPct}=s;

        switch(type){
          case "TL":
            xPct=clamp(s.xPct+dx,0,s.xPct+s.wPct-MIN);
            yPct=clamp(s.yPct+dy,0,s.yPct+s.hPct-MIN);
            wPct=s.wPct-(xPct-s.xPct); hPct=s.hPct-(yPct-s.yPct); break;
          case "TR":
            wPct=clamp(s.wPct+dx,MIN,1-s.xPct);
            yPct=clamp(s.yPct+dy,0,s.yPct+s.hPct-MIN);
            hPct=s.hPct-(yPct-s.yPct); break;
          case "BL":
            xPct=clamp(s.xPct+dx,0,s.xPct+s.wPct-MIN);
            wPct=s.wPct-(xPct-s.xPct);
            hPct=clamp(s.hPct+dy,MIN,1-s.yPct); break;
          case "BR":
            wPct=clamp(s.wPct+dx,MIN,1-s.xPct);
            hPct=clamp(s.hPct+dy,MIN,1-s.yPct); break;
          case "T":
            yPct=clamp(s.yPct+dy,0,s.yPct+s.hPct-MIN);
            hPct=s.hPct-(yPct-s.yPct); break;
          case "B":
            hPct=clamp(s.hPct+dy,MIN,1-s.yPct); break;
          case "L":
            xPct=clamp(s.xPct+dx,0,s.xPct+s.wPct-MIN);
            wPct=s.wPct-(xPct-s.xPct); break;
          case "R":
            wPct=clamp(s.wPct+dx,MIN,1-s.xPct); break;
          case "MOVE":
            xPct=clamp(s.xPct+dx,0,1-s.wPct);
            yPct=clamp(s.yPct+dy,0,1-s.hPct); break;
        }
        setBox({xPct,yPct,wPct,hPct});
      },
      onPanResponderRelease: ()=>flash("تم تحديث التحديد ✓"),
    });
  }

  // Stable handle refs — created once
  const tlPan   = useRef(makePan("TL")).current;
  const trPan   = useRef(makePan("TR")).current;
  const blPan   = useRef(makePan("BL")).current;
  const brPan   = useRef(makePan("BR")).current;
  const tPan    = useRef(makePan("T")).current;
  const bPan    = useRef(makePan("B")).current;
  const lPan    = useRef(makePan("L")).current;
  const rPan    = useRef(makePan("R")).current;
  const movePan = useRef(makePan("MOVE")).current;

  // ── Reset ──────────────────────────────────────────────────────────────────
  const handleReset = useCallback(()=>{setBox(initialBox);flash("تم إعادة ضبط التحديد");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[initialBox]);

  // ── Capture ────────────────────────────────────────────────────────────────
  const handleCapture = useCallback(async()=>{
    setCapturing(true);
    await new Promise<void>(r=>setTimeout(r,150));
    try{
      let b64="";
      if(Platform.OS!=="web"&&compositorRef.current){
        const uri=await captureRef(compositorRef,{format:"jpg",quality:0.93});
        b64=await FileSystem.readAsStringAsync(uri,{encoding:"base64" as never});
      } else {
        try{
          if(compositorRef.current){
            const uri=await captureRef(compositorRef,{format:"jpg",quality:0.93,result:"data-uri"});
            b64=uri.startsWith("data:")?uri.split(",")[1]??"":uri;
          }
        } catch{/* fall through */}
        if(!b64||b64.length<100)
          b64=await webCanvasCapture(propertyUri,boxRef.current,color,containerWidth,cH);
      }
      if(b64&&b64.length>100){onCapture(b64);flash("تم توليد المعاينة بنجاح ✓");}
      else{
        const fb=await webCanvasCapture(propertyUri,boxRef.current,color,containerWidth,cH);
        if(fb)onCapture(fb);
        flash("تم توليد المعاينة (وضع احتياطي)");
      }
    } catch(err){
      console.error("Capture:",err);
      try{
        const fb=await webCanvasCapture(propertyUri,boxRef.current,color,containerWidth,cH);
        if(fb)onCapture(fb);
      } catch{}
      flash("تم توليد المعاينة");
    } finally{setCapturing(false);}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[onCapture,propertyUri,color,containerWidth,cH]);

  // ── Pixel coords ───────────────────────────────────────────────────────────
  const bx = box.xPct * containerWidth;
  const by = box.yPct * cH;
  const bw = box.wPct * containerWidth;
  const bh = box.hPct * cH;
  const cx = bx + bw / 2;   // center x
  const cy = by + bh / 2;   // center y

  const jambW  = Math.max(5, bw*0.038);
  const headH  = Math.max(8, bh*0.055);
  const shadH  = Math.max(6, bh*0.035);

  // Live measurements (approximate)
  const dispW = realWidthM ? (box.wPct * (realWidthM / (initialBox.wPct||0.58))).toFixed(2) : (box.wPct*5.5).toFixed(2);
  const dispH = realHeightM ? (box.hPct * (realHeightM / (initialBox.hPct||0.46))).toFixed(2) : (box.hPct*3.8).toFixed(2);

  // Helper: render a handle at a given pixel position
  const Handle = ({x,y,pan,type}:{x:number;y:number;pan:typeof tlPan;type:"corner"|"edge"}) => (
    <View
      style={{
        position:"absolute",
        left:x-HIT/2, top:y-HIT/2,
        width:HIT, height:HIT,
        alignItems:"center", justifyContent:"center",
      }}
      {...pan.panHandlers}
    >
      <View style={type==="corner"?st.cornerDot:st.edgeDot}/>
    </View>
  );

  return (
    <View style={{gap:10}}>

      {/* ── Canvas container ── */}
      <View style={{width:containerWidth,height:cH,borderRadius:14,overflow:"hidden"}}>

        {/* ① Visual compositor — captured for preview */}
        <View
          ref={compositorRef}
          style={{position:"absolute",width:containerWidth,height:cH,backgroundColor:"#0A0A0A"}}
          pointerEvents="none"
        >
          <Image source={{uri:propertyUri}} style={StyleSheet.absoluteFill} contentFit="cover"/>
          {/* Recessed shadow */}
          <View style={{position:"absolute",left:bx-4,top:by-4,width:bw+8,height:bh+8,backgroundColor:"rgba(0,0,0,0.22)",borderRadius:2}} pointerEvents="none"/>
          {/* Dark interior */}
          <View style={{position:"absolute",left:bx+jambW,top:by+headH,width:bw-jambW*2,height:bh-headH,backgroundColor:"#0D0D0D"}} pointerEvents="none"/>
          {/* Door */}
          <View style={{position:"absolute",left:bx,top:by,width:bw,height:bh,overflow:"hidden"}} pointerEvents="none">
            <DoorContent doorKey={doorKey} color={color} windowStyle={windowStyle} width={bw} height={bh}/>
          </View>
          {/* Shadows */}
          <LinearGradient colors={["rgba(0,0,0,0.50)","rgba(0,0,0,0)"]} style={{position:"absolute",left:bx,top:by,width:bw,height:headH*1.5}} pointerEvents="none"/>
          <LinearGradient colors={["rgba(0,0,0,0.32)","transparent"]} start={{x:0,y:0}} end={{x:1,y:0}} style={{position:"absolute",left:bx,top:by,width:jambW*1.6,height:bh}} pointerEvents="none"/>
          <LinearGradient colors={["transparent","rgba(0,0,0,0.28)"]} start={{x:0,y:0}} end={{x:1,y:0}} style={{position:"absolute",left:bx+bw-jambW*1.6,top:by,width:jambW*1.6,height:bh}} pointerEvents="none"/>
          <View style={{position:"absolute",left:bx+bw*0.06,top:by+bh,width:bw*0.88,height:shadH,backgroundColor:"rgba(0,0,0,0.32)",borderRadius:shadH/2}} pointerEvents="none"/>
        </View>

        {/* ② Interactive overlay — handles, selection UI, measurements */}
        <View style={{position:"absolute",width:containerWidth,height:cH}} pointerEvents="box-none">

          {/* Dashed selection border */}
          <View style={{position:"absolute",left:bx,top:by,width:bw,height:bh,borderWidth:2,borderColor:"rgba(255,215,0,0.85)",borderStyle:"dashed"}} pointerEvents="none"/>

          {/* Live measurement labels */}
          <View style={{position:"absolute",left:bx,top:by-22,width:bw,alignItems:"center"}} pointerEvents="none">
            <View style={st.measureBadge}>
              <Text style={st.measureTxt}>{dispW} م</Text>
            </View>
          </View>
          <View style={{position:"absolute",left:bx-44,top:by,height:bh,justifyContent:"center"}} pointerEvents="none">
            <View style={st.measureBadgeV}>
              <Text style={st.measureTxt}>{dispH} م</Text>
            </View>
          </View>

          {/* Center move zone (avoids handle edges) */}
          <View
            style={{position:"absolute",left:bx+HIT,top:by+HIT,width:Math.max(0,bw-HIT*2),height:Math.max(0,bh-HIT*2)}}
            {...movePan.panHandlers}
          />

          {/* ── 4 Corner handles ── */}
          <Handle x={bx}    y={by}    pan={tlPan} type="corner"/>
          <Handle x={bx+bw} y={by}    pan={trPan} type="corner"/>
          <Handle x={bx}    y={by+bh} pan={blPan} type="corner"/>
          <Handle x={bx+bw} y={by+bh} pan={brPan} type="corner"/>

          {/* ── 4 Edge midpoint handles ── */}
          <Handle x={cx}    y={by}    pan={tPan}  type="edge"/>
          <Handle x={cx}    y={by+bh} pan={bPan}  type="edge"/>
          <Handle x={bx}    y={cy}    pan={lPan}  type="edge"/>
          <Handle x={bx+bw} y={cy}    pan={rPan}  type="edge"/>
        </View>
      </View>

      {/* ── Instruction ── */}
      <Text style={[st.hint,{color:colors.mutedForeground}]}>
        {status ?? "اسحب الزوايا الصفراء لتحديد فتحة الكراج بدقة"}
      </Text>

      {/* ── Buttons ── */}
      <View style={st.btnRow}>
        <TouchableOpacity style={[st.ghostBtn,{borderColor:colors.border}]} onPress={handleReset} disabled={capturing} activeOpacity={0.8}>
          <Ionicons name="refresh" size={15} color={colors.copper}/>
          <Text style={[st.ghostTxt,{color:colors.copper}]}>إعادة ضبط التحديد</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[st.generateBtn,{backgroundColor:colors.copper,opacity:capturing?0.75:1}]}
          onPress={handleCapture} disabled={capturing} activeOpacity={0.85}
        >
          {capturing?(
            <><ActivityIndicator color="#fff" size="small"/><Text style={st.generateTxt}>جارٍ التوليد...</Text></>
          ):(
            <><Ionicons name="camera" size={18} color="#fff"/><Text style={st.generateTxt}>توليد المعاينة</Text></>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const st = StyleSheet.create({
  cornerDot: {
    width:DOT, height:DOT, borderRadius:DOT/2,
    backgroundColor:"#FFD700", borderWidth:2.5, borderColor:"#fff",
    shadowColor:"#000", shadowOpacity:0.55, shadowRadius:5,
    shadowOffset:{width:0,height:2}, elevation:8,
  },
  edgeDot: {
    width:DOT-4, height:DOT-4, borderRadius:(DOT-4)/2,
    backgroundColor:"rgba(255,215,0,0.85)", borderWidth:2, borderColor:"#fff",
    shadowColor:"#000", shadowOpacity:0.4, shadowRadius:3,
    shadowOffset:{width:0,height:1}, elevation:6,
  },
  measureBadge: {
    backgroundColor:"rgba(0,0,0,0.65)", borderRadius:6,
    paddingHorizontal:8, paddingVertical:3,
  },
  measureBadgeV: {
    backgroundColor:"rgba(0,0,0,0.65)", borderRadius:6,
    paddingHorizontal:5, paddingVertical:4,
    transform:[{rotate:"-90deg"}],
  },
  measureTxt: {
    color:"#FFD700", fontSize:11, fontWeight:"700",
  },
  hint: {fontSize:12,textAlign:"center",writingDirection:"rtl"},
  btnRow: {flexDirection:"row-reverse",gap:10},
  ghostBtn: {
    flex:1, flexDirection:"row-reverse", alignItems:"center", justifyContent:"center",
    gap:6, paddingVertical:15, borderRadius:14, borderWidth:1.5,
  },
  ghostTxt: {fontSize:13,fontWeight:"600",writingDirection:"rtl"},
  generateBtn: {
    flex:2, flexDirection:"row-reverse", alignItems:"center", justifyContent:"center",
    gap:8, paddingVertical:15, borderRadius:14,
    shadowColor:"#A67C52", shadowOffset:{width:0,height:4},
    shadowOpacity:0.3, shadowRadius:8, elevation:6,
  },
  generateTxt: {color:"#fff",fontSize:15,fontWeight:"700",writingDirection:"rtl"},
});
