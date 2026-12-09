import {AbsoluteFill, CanvasImage, Interactive, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio, Video} from '@remotion/media';

export type VideoProps = {
  title: string;
  detail: string;
  closing: string;
  label: string;
  voice: string;
  footage: string;
};

const Panel = ({eyebrow, title, detail}: {eyebrow: string; title: string; detail: string}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return <AbsoluteFill style={{justifyContent:'center', padding:100, paddingBottom:220}}>
    <Interactive.Div name="Story card" style={{opacity:interpolate(frame,[0,.45*fps],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'}),translate:`0px ${interpolate(frame,[0,.5*fps],[36,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp'})}px`}}>
      <div style={{color:'#c6a2ff', fontSize:27, letterSpacing:5, textTransform:'uppercase',marginBottom:40}}>{eyebrow}</div>
      <h1 style={{fontSize:96,lineHeight:1.08,letterSpacing:-3,margin:'0 0 44px',maxWidth:830}}>{title}</h1>
      <div style={{width:100,height:8,background:'#b88aff',borderRadius:4,marginBottom:40}} />
      <p style={{fontSize:39,lineHeight:1.45,color:'#ddd1ee',maxWidth:790,margin:0}}>{detail}</p>
    </Interactive.Div>
  </AbsoluteFill>;
};

export const LogicaVideo = ({title,detail,closing,label,voice,footage}: VideoProps) => {
  const {fps}=useVideoConfig();
  return <AbsoluteFill style={{background:'linear-gradient(145deg,#201331,#38204f)',color:'#fff',fontFamily:'Arial,sans-serif'}}>
    {footage ? <Video src={staticFile(footage)} muted style={{width:'100%',height:'100%',objectFit:'contain',opacity:.35}}/> : null}
    <div style={{position:'absolute',right:-260,top:400,width:650,height:650,border:'2px solid #7a519e',borderRadius:'50%'}} />
    <div style={{position:'absolute',right:-170,top:490,width:470,height:470,border:'2px solid #7a519e',borderRadius:'50%'}} />
    <Interactive.Div name="Logica branding" style={{position:'absolute',left:100,top:120,display:'flex',alignItems:'center',gap:24}}>
      <CanvasImage src={staticFile('logica.png')} style={{width:86,height:86,borderRadius:22}}/>
      <div style={{fontSize:31,fontWeight:700}}>LOGICA TECHNOLOGY</div>
    </Interactive.Div>
    <Sequence name="Opening" from={0} durationInFrames={4*fps}><Panel eyebrow="A local editing workflow" title={title} detail={detail}/></Sequence>
    <Sequence name="Editing" from={4*fps} durationInFrames={5*fps}><Panel eyebrow="From your existing assets" title="Clips. Captions. Branding." detail="Your original clips stay unchanged. Each edit has a source and a reviewable output."/></Sequence>
    <Sequence name="Review" from={9*fps} durationInFrames={5*fps}><Panel eyebrow="You stay in control" title={closing} detail="The finished draft waits for your review before posting."/></Sequence>
    <Interactive.Div name="Review label" style={{position:'absolute',left:100,right:100,bottom:220,borderTop:'1px solid #725189',paddingTop:30,fontSize:27,letterSpacing:2,color:'#c6a2ff'}}>{label}</Interactive.Div>
    {voice ? <Audio src={staticFile(voice)}/> : null}
  </AbsoluteFill>;
};
