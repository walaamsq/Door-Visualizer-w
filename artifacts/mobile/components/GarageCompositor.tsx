/**
 * GarageCompositor — 60fps interaction + photo-realistic compositing
 *
 * Interaction architecture (60fps):
 *   Animated.Value refs for bx/by/bw/bh → setValue() in gesture handler
 *   → zero React re-renders during drag → native-speed overlay updates
 *   → RAF-throttled setState for door compositor synchronisation
 *
 * Realism layers (compositor view, bottom → top):
 *   1  Background photo
 *   2  Outer shadow/halo behind door (depth cue)
 *   3  Recessed interior (dark void showing through the opening sides)
 *   4  Side reveals (left/right interior wall strips, perspective-correct)
 *   5  Top lintel reveal (ceiling strip above door in depth)
 *   6  DOOR FACE  ← 3D perspective transform (rotateX + rotateY from box position)
 *   7  Ambient occlusion overlay on door edges (4 gradient strips)
 *   8  Bottom ground shadow (wide soft ellipse)
 *   9  Top specular highlight (thin bright line at top of door)
 *  10  Edge-blend gradient (soft fade door into surroundings on all sides)
 */

import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import React, {
  useCallback, useEffect, useRef, useState,
} from "react";
import {
  ActivityIndicator,
  Animated,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { captureRef } from "react-native-view-shot";
import { useColors } from "@/hooks/useColors";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface Box { xPct:number; yPct:number; wPct:number; hPct:number; }

interface Props {
  propertyUri:    string;
  doorKey:        string;
  color:          string;
  windowStyle:    string;
  initialBox:     Box;
  containerWidth: number;
  realWidthM?:    number;
  realHeightM?:   number;
  onCapture:      (base64:string)=>void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Colour palette
// ─────────────────────────────────────────────────────────────────────────────

interface CS { base:string;light:string;lighter:string;dark:string;darker:string;highlight:string;frame:string; }
const PAL:Record<string,CS>={
  أبيض: {base:"#E8E4DC",light:"#F2EFE8",lighter:"#FAFAF6",dark:"#C8C4BC",darker:"#AEAAA2",highlight:"#FFFFFF",frame:"#B0ACA4"},
  بيج:  {base:"#C4A87A",light:"#D4BC90",lighter:"#E2CEA6",dark:"#A89060",darker:"#8C7850",highlight:"#EAD8B0",frame:"#8C7850"},
  رمادي:{base:"#787E84",light:"#8C9298",lighter:"#A6ACB2",dark:"#606670",darker:"#4A5058",highlight:"#BCC4CC",frame:"#4A5058"},
  أسود: {base:"#282828",light:"#343434",lighter:"#444444",dark:"#181818",darker:"#0C0C0C",highlight:"#555555",frame:"#111111"},
  خشبي: {base:"#7C4E2A",light:"#8E6038",lighter:"#A8784C",dark:"#643C1E",darker:"#4E2E14",highlight:"#B89060",frame:"#4E2E14"},
  ذهبي: {base:"#C9A84C",light:"#DDB85E",lighter:"#EDD070",dark:"#B4943C",darker:"#9A7E2E",highlight:"#F5E090",frame:"#9A7E2E"},
  فضي:  {base:"#A8B4BC",light:"#BCC8D0",lighter:"#D0DCE4",dark:"#909CA4",darker:"#78848C",highlight:"#E0ECF4",frame:"#78848C"},
  أزرق: {base:"#1E4A7E",light:"#265A96",lighter:"#2E6AAE",dark:"#163A66",darker:"#0E2A4E",highlight:"#4080CC",frame:"#0E2A4E"},
};
const FB:CS={base:"#A8A49C",light:"#B8B4AC",lighter:"#C8C4BC",dark:"#888480",darker:"#686460",highlight:"#D0CCC4",frame:"#686460"};
const cs=(c:string)=>PAL[c]??FB;

// ─────────────────────────────────────────────────────────────────────────────
// Door face renderers
// ─────────────────────────────────────────────────────────────────────────────

const GlassPane=React.memo(({w,h,fc}:{w:number;h:number;fc:string})=>(
  <View style={{width:w,height:h,borderWidth:1,borderColor:fc,overflow:"hidden",borderRadius:1}}>
    <LinearGradient colors={["#C8DCF0","#88AABCF0","#B0CCE0"]} locations={[0,0.5,1]} style={StyleSheet.absoluteFill}/>
    <View style={{position:"absolute",top:3,left:5,width:w*0.3,height:h*0.3,backgroundColor:"rgba(255,255,255,0.45)",borderRadius:1,transform:[{skewY:"-8deg"}]}}/>
    <View style={{position:"absolute",top:0,left:0,right:0,height:1,backgroundColor:"rgba(255,255,255,0.6)"}}/>
  </View>
));
GlassPane.displayName="GlassPane";

const DoorContent=React.memo(({doorKey,color,windowStyle,width:w,height:h}:
  {doorKey:string;color:string;windowStyle:string;width:number;height:number})=>{
  const c=cs(color);
  const hasWin=!["صلب بدون نوافذ","بدون نوافذ","solid"].includes(windowStyle);

  if(doorKey==="panorama"){
    const n=3; const cw=(w-(n-1)*4)/n;
    return(
      <View style={{width:w,height:h,flexDirection:"row",gap:4}}>
        {Array.from({length:n}).map((_,i)=>(
          <View key={i} style={{width:cw,height:h,overflow:"hidden",borderWidth:1.5,borderColor:c.frame,borderRadius:1}}>
            <LinearGradient colors={["#C8DDF0E0","#88AABCF0","#AECCE0D0"]} locations={[0,0.5,1]} style={StyleSheet.absoluteFill}/>
            <LinearGradient colors={[c.lighter,c.base]} style={{position:"absolute",bottom:0,left:0,right:0,height:18}}/>
            <View style={{position:"absolute",top:12,left:8,width:cw*0.22,height:"33%",backgroundColor:"rgba(255,255,255,0.4)",borderRadius:2,transform:[{skewY:"-10deg"}]}}/>
            <View style={{position:"absolute",top:0,left:0,right:0,height:2,backgroundColor:"rgba(255,255,255,0.5)"}}/>
          </View>
        ))}
      </View>
    );
  }
  if(doorKey==="roll"){
    const n=Math.max(9,Math.round(h/16)); const sh=h/n;
    return(
      <View style={{width:w,height:h,overflow:"hidden"}}>
        {Array.from({length:n}).map((_,i)=>(
          <LinearGradient key={i} colors={[c.lighter,c.light,c.base,c.dark]} locations={[0,0.1,0.5,1]}
            style={{width:w,height:sh,borderBottomWidth:1,borderBottomColor:c.darker}}>
            <View style={{position:"absolute",top:0,left:0,right:0,height:1.5,backgroundColor:c.highlight,opacity:0.75}}/>
          </LinearGradient>
        ))}
      </View>
    );
  }
  if(doorKey==="sliding"){
    const hw=w/2-3;
    return(
      <View style={{width:w,height:h,flexDirection:"row",gap:6,overflow:"hidden"}}>
        {[0,1].map(i=>(
          <LinearGradient key={i} colors={[c.lighter,c.light,c.base,c.dark]} locations={[0,0.15,0.45,1]}
            style={{width:hw,height:h,borderWidth:1.5,borderColor:c.frame,borderRadius:2}}>
            <View style={{position:"absolute",left:"48%",top:10,bottom:10,width:1,backgroundColor:c.darker,opacity:0.5}}/>
            <View style={{position:"absolute",top:0,left:0,right:0,height:2.5,backgroundColor:c.highlight,opacity:0.7}}/>
            {hasWin&&(
              <View style={{position:"absolute",top:"18%",left:10,right:10,height:"38%",borderRadius:3,overflow:"hidden",borderWidth:1,borderColor:c.frame}}>
                <LinearGradient colors={["#C8DDF0","#88AABC"]} style={StyleSheet.absoluteFill}/>
                <View style={{position:"absolute",top:4,left:6,width:"25%",height:"35%",backgroundColor:"rgba(255,255,255,0.4)",borderRadius:2,transform:[{skewY:"-8deg"}]}}/>
              </View>
            )}
          </LinearGradient>
        ))}
      </View>
    );
  }
  // sectional (default)
  const n=4; const ph=h/n;
  return(
    <View style={{width:w,height:h,overflow:"hidden"}}>
      {Array.from({length:n}).map((_,i)=>(
        <LinearGradient key={i} colors={[c.lighter,c.light,c.base,c.dark,c.darker]} locations={[0,0.08,0.38,0.78,1]}
          style={{width:w,height:ph,borderBottomWidth:i<n-1?2:0,borderBottomColor:c.darker}}>
          <View style={{position:"absolute",top:0,left:0,right:0,height:2.5,backgroundColor:c.highlight,opacity:0.8}}/>
          <View style={{position:"absolute",top:ph*0.44,left:14,right:14,height:1,backgroundColor:c.darker,opacity:0.3}}/>
          {i===0&&hasWin&&(
            <View style={{position:"absolute",bottom:8,left:0,right:0,flexDirection:"row",paddingHorizontal:w*0.07,gap:5}}>
              {[0,1,2,3].map(j=><GlassPane key={j} w={(w*0.86)/4-5} h={ph*0.6} fc={c.frame}/>)}
            </View>
          )}
        </LinearGradient>
      ))}
    </View>
  );
});
DoorContent.displayName="DoorContent";

// ─────────────────────────────────────────────────────────────────────────────
// Perspective helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Estimate camera angles from the box position within the frame. */
function perspectiveAngles(box:Box):{rx:number;ry:number;reveal:number} {
  const cx = box.xPct + box.wPct / 2;  // 0=left,1=right
  const cy = box.yPct + box.hPct / 2;  // 0=top,1=bottom
  // Door on right side → camera is to the left → slight +rotateY (door faces right)
  // Door on left side  → camera is to the right → slight -rotateY
  const ry = (cx - 0.5) * 12;          // -6°…+6°
  // Door at top → camera looking down → positive rotateX
  // Door at bottom → camera looking up → negative rotateX
  const rx = (cy - 0.5) * -8;          // -4°…+4°
  // Side reveal width: more angle → more reveal visible
  const reveal = Math.abs(ry) * 1.8;   // 0–11px
  return { rx, ry, reveal };
}

// ─────────────────────────────────────────────────────────────────────────────
// Web canvas capture (perspective-aware)
// ─────────────────────────────────────────────────────────────────────────────

async function webCanvasCapture(
  uri:string, box:Box, color:string, cW:number, cH:number,
):Promise<string> {
  const c = cs(color);
  return new Promise<string>(resolve=>{
    if(typeof document==="undefined"){resolve("");return;}
    const canvas = document.createElement("canvas");
    canvas.width=cW; canvas.height=cH;
    const ctx = canvas.getContext("2d");
    if(!ctx){resolve("");return;}

    const bx=box.xPct*cW, by=box.yPct*cH, bw=box.wPct*cW, bh=box.hPct*cH;
    const {ry, reveal} = perspectiveAngles(box);
    const skew = Math.tan(ry*Math.PI/180) * 0.5; // subtle horizontal shear

    const drawDoor=()=>{
      // 1. Outer shadow halo
      const halo=ctx.createRadialGradient(bx+bw/2,by+bh/2,bw*0.3,bx+bw/2,by+bh/2,bw*0.8);
      halo.addColorStop(0,"rgba(0,0,0,0)"); halo.addColorStop(1,"rgba(0,0,0,0.25)");
      ctx.fillStyle=halo; ctx.fillRect(bx-20,by-20,bw+40,bh+40);

      // 2. Interior depth (dark void)
      ctx.fillStyle="#0A0A0A"; ctx.fillRect(bx+reveal,by+12,bw-reveal*2,bh-12);

      // 3. Side reveals
      if(reveal>0){
        const leftG=ctx.createLinearGradient(bx,0,bx+reveal,0);
        leftG.addColorStop(0,"rgba(0,0,0,0.7)"); leftG.addColorStop(1,"rgba(0,0,0,0.2)");
        ctx.fillStyle=leftG; ctx.fillRect(bx,by,reveal,bh);
        const rightG=ctx.createLinearGradient(bx+bw-reveal,0,bx+bw,0);
        rightG.addColorStop(0,"rgba(0,0,0,0.2)"); rightG.addColorStop(1,"rgba(0,0,0,0.7)");
        ctx.fillStyle=rightG; ctx.fillRect(bx+bw-reveal,by,reveal,bh);
      }

      // 4. Draw door panels with perspective shear
      ctx.save();
      ctx.transform(1, 0, skew, 1, 0, 0);  // shear approximates rotateY
      const pn=4; const ph=bh/pn;
      for(let i=0;i<pn;i++){
        const py=by+i*ph;
        const pg=ctx.createLinearGradient(0,py,0,py+ph);
        pg.addColorStop(0,c.lighter); pg.addColorStop(0.12,c.light);
        pg.addColorStop(0.42,c.base); pg.addColorStop(0.82,c.dark); pg.addColorStop(1,c.darker);
        ctx.fillStyle=pg; ctx.fillRect(bx+reveal,py,bw-reveal*2,ph);
        if(i<pn-1){ctx.fillStyle=c.darker;ctx.fillRect(bx+reveal,py+ph-1.5,bw-reveal*2,2.5);}
        ctx.fillStyle=c.highlight; ctx.globalAlpha=0.8; ctx.fillRect(bx+reveal,py,bw-reveal*2,2.5);
        ctx.globalAlpha=1;
      }
      ctx.restore();

      // 5. Ambient occlusion at door edges
      const aoW=bw*0.08;
      const leftAO=ctx.createLinearGradient(bx+reveal,0,bx+reveal+aoW,0);
      leftAO.addColorStop(0,"rgba(0,0,0,0.42)"); leftAO.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=leftAO; ctx.fillRect(bx+reveal,by,aoW,bh);
      const rightAO=ctx.createLinearGradient(bx+bw-reveal-aoW,0,bx+bw-reveal,0);
      rightAO.addColorStop(0,"rgba(0,0,0,0)"); rightAO.addColorStop(1,"rgba(0,0,0,0.42)");
      ctx.fillStyle=rightAO; ctx.fillRect(bx+bw-reveal-aoW,by,aoW,bh);

      // 6. Top header shadow (strongest shadow)
      const topG=ctx.createLinearGradient(0,by,0,by+bh*0.12);
      topG.addColorStop(0,"rgba(0,0,0,0.72)"); topG.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=topG; ctx.fillRect(bx+reveal,by,bw-reveal*2,bh*0.12);

      // 7. Top lintel (concrete header above door)
      const lintelG=ctx.createLinearGradient(0,by-8,0,by+3);
      lintelG.addColorStop(0,"rgba(0,0,0,0.4)"); lintelG.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=lintelG; ctx.fillRect(bx-2,by-8,bw+4,11);

      // 8. Ground cast shadow
      const shadY=by+bh, shadH2=bh*0.055;
      const shadowG=ctx.createRadialGradient(bx+bw/2,shadY,bw*0.05,bx+bw/2,shadY,bw*0.6);
      shadowG.addColorStop(0,"rgba(0,0,0,0.48)"); shadowG.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=shadowG; ctx.fillRect(bx-bw*0.1,shadY,bw*1.2,shadH2*2);

      // 9. Top specular highlight
      ctx.fillStyle="rgba(255,255,255,0.12)";
      ctx.fillRect(bx+reveal+2,by+3,bw-reveal*2-4,2);

      // 10. Edge blend (outer glow fade into background)
      const edgeBlendW=bw*0.04, edgeBlendH=bh*0.04;
      const leftBlend=ctx.createLinearGradient(bx,0,bx+edgeBlendW,0);
      leftBlend.addColorStop(0,"rgba(0,0,0,0.0)"); leftBlend.addColorStop(0.6,"rgba(0,0,0,0.12)"); leftBlend.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=leftBlend; ctx.fillRect(bx-edgeBlendW,by,edgeBlendW*2,bh);
      const rightBlend=ctx.createLinearGradient(bx+bw-edgeBlendW,0,bx+bw+edgeBlendW,0);
      rightBlend.addColorStop(0,"rgba(0,0,0,0)"); rightBlend.addColorStop(0.4,"rgba(0,0,0,0.12)"); rightBlend.addColorStop(1,"rgba(0,0,0,0.0)");
      ctx.fillStyle=rightBlend; ctx.fillRect(bx+bw-edgeBlendW,by,edgeBlendW*2,bh);
      const topBlend=ctx.createLinearGradient(0,by-edgeBlendH,0,by+edgeBlendH);
      topBlend.addColorStop(0,"rgba(0,0,0,0)"); topBlend.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=topBlend; ctx.fillRect(bx,by-edgeBlendH,bw,edgeBlendH*2);

      resolve(canvas.toDataURL("image/jpeg",0.95).split(",")[1]??"");
    };

    const img=document.createElement("img") as HTMLImageElement;
    img.crossOrigin="anonymous";
    img.onload=()=>{
      const ia=img.naturalWidth/img.naturalHeight, ca=cW/cH;
      let sx=0,sy=0,sw=img.naturalWidth,sh=img.naturalHeight;
      if(ia>ca){sw=sh*ca;sx=(img.naturalWidth-sw)/2;}
      else{sh=sw/ca;sy=(img.naturalHeight-sh)/2;}
      ctx.drawImage(img,sx,sy,sw,sh,0,0,cW,cH);
      drawDoor();
    };
    img.onerror=()=>{ctx.fillStyle="#1C1C1C";ctx.fillRect(0,0,cW,cH);drawDoor();};
    img.src=uri;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const HIT = 56;   // invisible touch target size
const DOT = 24;   // visible handle diameter
const MIN = 0.06;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
type HT = "TL"|"TR"|"BL"|"BR"|"T"|"B"|"L"|"R"|"MOVE";

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

export default function GarageCompositor({
  propertyUri, doorKey, color, windowStyle,
  initialBox, containerWidth,
  realWidthM, realHeightM,
  onCapture,
}: Props) {
  const colors        = useColors();
  const compositorRef = useRef<View>(null);
  const cH            = Math.round(containerWidth * 0.72);

  // ── Animated pixel coords (60fps overlay) ──────────────────────────────────
  const aBx = useRef(new Animated.Value(initialBox.xPct * containerWidth)).current;
  const aBy = useRef(new Animated.Value(initialBox.yPct * cH)).current;
  const aBw = useRef(new Animated.Value(initialBox.wPct * containerWidth)).current;
  const aBh = useRef(new Animated.Value(initialBox.hPct * cH)).current;

  // ── React state (compositor, measurements — only updated on RAF) ────────────
  const [box, setBox]       = useState<Box>(initialBox);
  const [capturing, setCap] = useState(false);
  const [status, setStatus] = useState<string|null>(null);

  const boxRef   = useRef<Box>(initialBox);
  const startBox = useRef<Box>(initialBox);
  const rafRef   = useRef<number|null>(null);

  const flash=(msg:string)=>{setStatus(msg);setTimeout(()=>setStatus(null),1800);};

  // Sync Animated values when initialBox changes (reset)
  useEffect(()=>{
    aBx.setValue(initialBox.xPct*containerWidth);
    aBy.setValue(initialBox.yPct*cH);
    aBw.setValue(initialBox.wPct*containerWidth);
    aBh.setValue(initialBox.hPct*cH);
    setBox(initialBox);
    boxRef.current=initialBox;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[initialBox.xPct,initialBox.yPct,initialBox.wPct,initialBox.hPct]);

  // ── Box update: Animated values instantly, React state via RAF ─────────────
  const updateBox=useCallback((b:Box)=>{
    const px={
      bx:b.xPct*containerWidth, by:b.yPct*cH,
      bw:b.wPct*containerWidth, bh:b.hPct*cH,
    };
    // 60fps: update Animated values directly
    aBx.setValue(px.bx); aBy.setValue(px.by);
    aBw.setValue(px.bw); aBh.setValue(px.bh);
    boxRef.current=b;
    // ~30fps: update React state for compositor & measurements
    if(rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current=requestAnimationFrame(()=>{setBox(b);rafRef.current=null;});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[containerWidth,cH]);

  // ── Gesture math ───────────────────────────────────────────────────────────
  function computeBox(type:HT, s:Box, dx:number, dy:number):Box {
    const rx=dx/containerWidth, ry=dy/cH;
    let {xPct,yPct,wPct,hPct}=s;
    switch(type){
      case"TL": xPct=clamp(s.xPct+rx,0,s.xPct+s.wPct-MIN); yPct=clamp(s.yPct+ry,0,s.yPct+s.hPct-MIN); wPct=s.wPct-(xPct-s.xPct); hPct=s.hPct-(yPct-s.yPct); break;
      case"TR": wPct=clamp(s.wPct+rx,MIN,1-s.xPct); yPct=clamp(s.yPct+ry,0,s.yPct+s.hPct-MIN); hPct=s.hPct-(yPct-s.yPct); break;
      case"BL": xPct=clamp(s.xPct+rx,0,s.xPct+s.wPct-MIN); wPct=s.wPct-(xPct-s.xPct); hPct=clamp(s.hPct+ry,MIN,1-s.yPct); break;
      case"BR": wPct=clamp(s.wPct+rx,MIN,1-s.xPct); hPct=clamp(s.hPct+ry,MIN,1-s.yPct); break;
      case"T":  yPct=clamp(s.yPct+ry,0,s.yPct+s.hPct-MIN); hPct=s.hPct-(yPct-s.yPct); break;
      case"B":  hPct=clamp(s.hPct+ry,MIN,1-s.yPct); break;
      case"L":  xPct=clamp(s.xPct+rx,0,s.xPct+s.wPct-MIN); wPct=s.wPct-(xPct-s.xPct); break;
      case"R":  wPct=clamp(s.wPct+rx,MIN,1-s.xPct); break;
      case"MOVE": xPct=clamp(s.xPct+rx,0,1-s.wPct); yPct=clamp(s.yPct+ry,0,1-s.hPct); break;
    }
    return{xPct,yPct,wPct,hPct};
  }

  // ── PanResponder factory ───────────────────────────────────────────────────
  function makePan(type:HT) {
    return PanResponder.create({
      onStartShouldSetPanResponder:()=>true,
      onMoveShouldSetPanResponder:()=>true,
      onPanResponderGrant:()=>{ startBox.current={...boxRef.current}; },
      onPanResponderMove:(_,g)=>{ updateBox(computeBox(type,startBox.current,g.dx,g.dy)); },
      onPanResponderRelease:()=>{ setBox({...boxRef.current}); flash("✓"); },
    });
  }

  // Stable PanResponder instances (created once)
  const pans = useRef({
    TL:makePan("TL"), TR:makePan("TR"), BL:makePan("BL"), BR:makePan("BR"),
    T:makePan("T"),   B:makePan("B"),   L:makePan("L"),   R:makePan("R"),
    MOVE:makePan("MOVE"),
  }).current;

  // ── Snap to center ─────────────────────────────────────────────────────────
  const handleSnapCenter=useCallback(()=>{
    const nb:Box={...boxRef.current,xPct:(1-boxRef.current.wPct)/2,yPct:(1-boxRef.current.hPct)/2};
    updateBox(nb); setBox(nb); flash("تم المحاذاة للمركز");
  },[updateBox]);

  // ── Reset ──────────────────────────────────────────────────────────────────
  const handleReset=useCallback(()=>{
    updateBox(initialBox); setBox(initialBox); flash("تم إعادة ضبط التحديد");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[initialBox,updateBox]);

  // ── Capture ────────────────────────────────────────────────────────────────
  const handleCapture=useCallback(async()=>{
    // Final sync before capture
    setBox({...boxRef.current});
    setCap(true);
    await new Promise<void>(r=>setTimeout(r,200));
    try{
      let b64="";
      if(Platform.OS!=="web"&&compositorRef.current){
        const uri=await captureRef(compositorRef,{format:"jpg",quality:0.95});
        b64=await FileSystem.readAsStringAsync(uri,{encoding:"base64" as never});
      } else {
        try{
          if(compositorRef.current){
            const uri=await captureRef(compositorRef,{format:"jpg",quality:0.95,result:"data-uri"});
            b64=uri.startsWith("data:")?uri.split(",")[1]??"":uri;
          }
        } catch{/* fall through to canvas */}
        if(!b64||b64.length<200)
          b64=await webCanvasCapture(propertyUri,boxRef.current,color,containerWidth,cH);
      }
      if(b64&&b64.length>200){onCapture(b64);flash("تم توليد المعاينة بنجاح ✓");}
      else{
        const fb=await webCanvasCapture(propertyUri,boxRef.current,color,containerWidth,cH);
        if(fb){onCapture(fb); flash("تم توليد المعاينة ✓");}
      }
    } catch(err){
      console.warn("Capture error:",err);
      try{const fb=await webCanvasCapture(propertyUri,boxRef.current,color,containerWidth,cH);if(fb)onCapture(fb);}catch{}
      flash("تم توليد المعاينة");
    } finally{setCap(false);}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[onCapture,propertyUri,color,containerWidth,cH]);

  // ── Derived pixel values (for compositor — follows React state) ─────────────
  const bx   = box.xPct * containerWidth;
  const by   = box.yPct * cH;
  const bw   = box.wPct * containerWidth;
  const bh   = box.hPct * cH;

  // Perspective angles from box position
  const {rx:pRx, ry:pRy, reveal} = perspectiveAngles(box);

  // Frame geometry
  const jambW  = Math.max(reveal+2, bw*0.04);
  const headH  = Math.max(10, bh*0.07);

  // Live measurements
  const dispW = realWidthM
    ? (box.wPct*(realWidthM/(initialBox.wPct||0.60))).toFixed(2)
    : (box.wPct*5.5).toFixed(2);
  const dispH = realHeightM
    ? (box.hPct*(realHeightM/(initialBox.hPct||0.46))).toFixed(2)
    : (box.hPct*3.8).toFixed(2);

  // Animated center coords (for mid-edge handles in overlay)
  const aCx = Animated.add(aBx, Animated.multiply(aBw, 0.5));
  const aCy = Animated.add(aBy, Animated.multiply(aBh, 0.5));

  // ── Handle visual ──────────────────────────────────────────────────────────
  const AHandle=({ax,ay,pan,type}:{ax:Animated.AnimatedNode;ay:Animated.AnimatedNode;pan:ReturnType<typeof PanResponder.create>;type:"corner"|"edge"})=>(
    <Animated.View
      style={{position:"absolute",width:HIT,height:HIT,
        left:Animated.subtract(ax as Animated.Value,HIT/2),
        top:Animated.subtract(ay as Animated.Value,HIT/2),
        alignItems:"center",justifyContent:"center"}}
      {...pan.panHandlers}
    >
      <View style={type==="corner"?st.cornerDot:st.edgeDot}/>
    </Animated.View>
  );

  return (
    <View style={{gap:10}}>
      {/* ── Canvas ─────────────────────────────────────────────────────────── */}
      <View style={{width:containerWidth,height:cH,borderRadius:16,overflow:"hidden",
        shadowColor:"#000",shadowOpacity:0.25,shadowRadius:12,shadowOffset:{width:0,height:4},elevation:8}}>

        {/* ① Compositor — captured for preview, never participates in touch */}
        <View
          ref={compositorRef}
          style={{position:"absolute",width:containerWidth,height:cH,backgroundColor:"#111"}}
          pointerEvents="none"
        >
          {/* Background photo */}
          <Image source={{uri:propertyUri}} style={StyleSheet.absoluteFill} contentFit="cover"/>

          {/* Layer 2: outer shadow halo behind door */}
          <View style={{position:"absolute",
            left:bx-8, top:by-8, width:bw+16, height:bh+16,
            backgroundColor:"rgba(0,0,0,0.30)", borderRadius:4}}
            pointerEvents="none"/>

          {/* Layer 3: recessed interior void */}
          <View style={{position:"absolute",
            left:bx+jambW, top:by+headH, width:bw-jambW*2, height:bh-headH+2,
            backgroundColor:"#080808"}}
            pointerEvents="none"/>

          {/* Layer 4a: left side reveal (interior wall strip) */}
          <LinearGradient colors={["rgba(0,0,0,0.78)","rgba(0,0,0,0.18)","rgba(0,0,0,0)"]}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{position:"absolute",left:bx,top:by,width:jambW+6,height:bh}}
            pointerEvents="none"/>

          {/* Layer 4b: right side reveal */}
          <LinearGradient colors={["rgba(0,0,0,0)","rgba(0,0,0,0.18)","rgba(0,0,0,0.78)"]}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{position:"absolute",left:bx+bw-jambW-6,top:by,width:jambW+6,height:bh}}
            pointerEvents="none"/>

          {/* Layer 5: top lintel / header reveal */}
          <LinearGradient colors={["rgba(0,0,0,0.80)","rgba(0,0,0,0.40)","rgba(0,0,0,0)"]}
            style={{position:"absolute",left:bx,top:by,width:bw,height:headH*2}}
            pointerEvents="none"/>

          {/* Layer 6: DOOR FACE with 3D perspective transform */}
          <View style={{
            position:"absolute", left:bx, top:by, width:bw, height:bh,
            overflow:"hidden",
            transform:[
              {perspective:600},
              {rotateY:`${pRy}deg`},
              {rotateX:`${pRx}deg`},
            ],
          }} pointerEvents="none">
            <DoorContent doorKey={doorKey} color={color} windowStyle={windowStyle} width={bw} height={bh}/>
          </View>

          {/* Layer 7: Ambient occlusion on door edges */}
          {/* Left AO */}
          <LinearGradient colors={["rgba(0,0,0,0.45)","rgba(0,0,0,0)"]}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{position:"absolute",left:bx,top:by,width:bw*0.10,height:bh}}
            pointerEvents="none"/>
          {/* Right AO */}
          <LinearGradient colors={["rgba(0,0,0,0)","rgba(0,0,0,0.45)"]}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{position:"absolute",left:bx+bw*0.90,top:by,width:bw*0.10,height:bh}}
            pointerEvents="none"/>
          {/* Bottom AO */}
          <LinearGradient colors={["rgba(0,0,0,0)","rgba(0,0,0,0.30)"]}
            style={{position:"absolute",left:bx,top:by+bh*0.75,width:bw,height:bh*0.25}}
            pointerEvents="none"/>

          {/* Layer 8: Ground cast shadow (wide soft ellipse below door) */}
          <LinearGradient
            colors={["rgba(0,0,0,0.50)","rgba(0,0,0,0.22)","rgba(0,0,0,0)"]}
            style={{position:"absolute",left:bx-bw*0.08,top:by+bh-2,width:bw*1.16,height:bh*0.10,borderRadius:bh*0.05}}
            pointerEvents="none"/>

          {/* Layer 9: top specular (thin bright line at very top of door) */}
          <View style={{position:"absolute",left:bx+jambW,top:by+headH-1,width:bw-jambW*2,height:2,
            backgroundColor:"rgba(255,255,255,0.14)"}} pointerEvents="none"/>

          {/* Layer 10: soft edge-blend gradients (feather door into background) */}
          <LinearGradient colors={["rgba(0,0,0,0.18)","rgba(0,0,0,0.0)"]}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{position:"absolute",left:bx-12,top:by-4,width:18,height:bh+8}}
            pointerEvents="none"/>
          <LinearGradient colors={["rgba(0,0,0,0.0)","rgba(0,0,0,0.18)"]}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{position:"absolute",left:bx+bw-6,top:by-4,width:18,height:bh+8}}
            pointerEvents="none"/>
        </View>

        {/* ② Interactive overlay — 60fps via Animated values */}
        <View style={{position:"absolute",width:containerWidth,height:cH}} pointerEvents="box-none">

          {/* Dashed selection border */}
          <Animated.View style={{position:"absolute",
            left:aBx, top:aBy, width:aBw, height:aBh,
            borderWidth:1.5, borderColor:"rgba(255,215,0,0.80)", borderStyle:"dashed"}}
            pointerEvents="none"/>

          {/* Live measurements */}
          <Animated.View style={{position:"absolute",left:aBx,top:Animated.subtract(aBy,22),width:aBw,alignItems:"center"}} pointerEvents="none">
            <View style={st.measureBadge}><Text style={st.measureTxt}>{dispW} م</Text></View>
          </Animated.View>
          <Animated.View style={{position:"absolute",left:Animated.subtract(aBx,46),top:aBy,height:aBh,justifyContent:"center"}} pointerEvents="none">
            <View style={st.measureBadgeV}><Text style={st.measureTxt}>{dispH} م</Text></View>
          </Animated.View>

          {/* Center move zone */}
          <Animated.View
            style={{position:"absolute",
              left:Animated.add(aBx,HIT), top:Animated.add(aBy,HIT),
              width:Animated.subtract(aBw,HIT*2), height:Animated.subtract(aBh,HIT*2)}}
            {...pans.MOVE.panHandlers}/>

          {/* 4 corners */}
          <AHandle ax={aBx}                      ay={aBy}                      pan={pans.TL} type="corner"/>
          <AHandle ax={Animated.add(aBx,aBw)}    ay={aBy}                      pan={pans.TR} type="corner"/>
          <AHandle ax={aBx}                      ay={Animated.add(aBy,aBh)}    pan={pans.BL} type="corner"/>
          <AHandle ax={Animated.add(aBx,aBw)}    ay={Animated.add(aBy,aBh)}    pan={pans.BR} type="corner"/>
          {/* 4 edge midpoints */}
          <AHandle ax={aCx}                      ay={aBy}                      pan={pans.T}  type="edge"/>
          <AHandle ax={aCx}                      ay={Animated.add(aBy,aBh)}    pan={pans.B}  type="edge"/>
          <AHandle ax={aBx}                      ay={aCy}                      pan={pans.L}  type="edge"/>
          <AHandle ax={Animated.add(aBx,aBw)}    ay={aCy}                      pan={pans.R}  type="edge"/>
        </View>
      </View>

      {/* ── Hint ─────────────────────────────────────────────────────────────── */}
      <Text style={[st.hint,{color:colors.mutedForeground}]}>
        {status && status!=="✓"
          ? status
          : "اسحب المركز للتحريك • اسحب الزوايا أو الأضلاع للتغيير الحجم"}
      </Text>

      {/* ── Buttons ──────────────────────────────────────────────────────────── */}
      <View style={st.btnRow}>
        <TouchableOpacity style={[st.smallBtn,{borderColor:colors.border}]} onPress={handleReset} disabled={capturing} activeOpacity={0.8}>
          <Ionicons name="refresh" size={14} color={colors.copper}/>
          <Text style={[st.smallBtnTxt,{color:colors.copper}]}>إعادة ضبط</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[st.smallBtn,{borderColor:colors.border}]} onPress={handleSnapCenter} disabled={capturing} activeOpacity={0.8}>
          <Ionicons name="contract-outline" size={14} color={colors.copper}/>
          <Text style={[st.smallBtnTxt,{color:colors.copper}]}>توسيط</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[st.generateBtn,{backgroundColor:colors.copper,opacity:capturing?0.75:1}]}
          onPress={handleCapture} disabled={capturing} activeOpacity={0.85}>
          {capturing
            ? <><ActivityIndicator color="#fff" size="small"/><Text style={st.generateTxt}>جارٍ التوليد…</Text></>
            : <><Ionicons name="camera" size={18} color="#fff"/><Text style={st.generateTxt}>توليد المعاينة</Text></>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────

const st=StyleSheet.create({
  cornerDot:{
    width:DOT,height:DOT,borderRadius:DOT/2,
    backgroundColor:"#FFD700",borderWidth:3,borderColor:"#fff",
    shadowColor:"#000",shadowOpacity:0.6,shadowRadius:6,shadowOffset:{width:0,height:2},elevation:10,
  },
  edgeDot:{
    width:DOT-6,height:DOT-6,borderRadius:(DOT-6)/2,
    backgroundColor:"rgba(255,215,0,0.88)",borderWidth:2.5,borderColor:"#fff",
    shadowColor:"#000",shadowOpacity:0.45,shadowRadius:4,shadowOffset:{width:0,height:1},elevation:7,
  },
  measureBadge:{
    backgroundColor:"rgba(0,0,0,0.70)",borderRadius:7,
    paddingHorizontal:8,paddingVertical:3,
  },
  measureBadgeV:{
    backgroundColor:"rgba(0,0,0,0.70)",borderRadius:7,
    paddingHorizontal:5,paddingVertical:4,
    transform:[{rotate:"-90deg"}],
  },
  measureTxt:{color:"#FFD700",fontSize:11,fontWeight:"700"},
  hint:{fontSize:12,textAlign:"center",writingDirection:"rtl",minHeight:18},
  btnRow:{flexDirection:"row-reverse",gap:8,alignItems:"center"},
  smallBtn:{
    flex:1,flexDirection:"row-reverse",alignItems:"center",justifyContent:"center",
    gap:5,paddingVertical:13,borderRadius:12,borderWidth:1.5,
  },
  smallBtnTxt:{fontSize:12,fontWeight:"600",writingDirection:"rtl"},
  generateBtn:{
    flex:2,flexDirection:"row-reverse",alignItems:"center",justifyContent:"center",
    gap:8,paddingVertical:15,borderRadius:14,
    shadowColor:"#A67C52",shadowOffset:{width:0,height:4},shadowOpacity:0.3,shadowRadius:8,elevation:7,
  },
  generateTxt:{color:"#fff",fontSize:15,fontWeight:"700",writingDirection:"rtl"},
});
