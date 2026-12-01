import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tool } from './media.js';
import { backgrounds, captionColors, filterGraphs, stickers, titleStyles, transitions, type Background, type Animation } from '../services/vlog-appearance.js';
import titleLayouts from '../services/vlog-title-layouts.json' with { type: 'json' };
import { fontFamilies } from '../services/vlog-fonts.js';
import { musicVolumes, type Timeline, type Scene, type Clip } from '../services/vlog-model.js';
type Source = {path:string;kind:string};
let emojiAssets: Promise<ReadonlyMap<string,string>> | undefined;
function loadEmojiAssets() {
 return emojiAssets ??= Promise.all(stickers.map(async (emoji) => {
  const name = Array.from(emoji, (char) => char.codePointAt(0)!.toString(16)).join('-');
  const data = await readFile(new URL(`../assets/vlog-stickers/${name}.png`, import.meta.url));
  return [emoji, data.toString('base64')] as const;
 })).then(entries => new Map(entries));
}

type TitleLayout = {
 photo?: number[]; perforated?: boolean;
 decor: {x: number; y: number; w: number; h: number; fill?: string; stroke?: string; line?: number; radius?: number; opacity?: number; circle?: boolean}[];
 text: {value: string; x?: number; y: number; px: number; width?: number; color: string; opacity?: number}[];
};
const escape = (value: string) => value.replace(/[&<>"']/g, (char) =>
 ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]!));

function titleOverlay(scene: Scene, palette: typeof titleStyles[number], layout: TitleLayout, width: number, height: number) {
 const colors: Record<string, string> = { bg: palette.bg, accent: palette.accent, text: palette.text, sub: palette.sub };
 const day = scene.titleDay ? `DAY ${scene.titleDay}` : '';
 const values: Record<string, string | undefined> = {
  day, number: scene.titleDay?.toString(), date: scene.titleDate, title: scene.titleText,
  dateWeekday: [scene.titleDate, scene.titleWeekday].filter(Boolean).join(' · '),
  dayDate: [day, scene.titleDate, scene.titleWeekday].filter(Boolean).join(' · '),
 };
 const resolve = (key?: string) => key ? colors[key] ?? key : 'none';
 const perforations = layout.perforated ? Array.from({length: 22}, (_, i) =>
  `<rect x="${width*(i<11?.035:.925)}" y="${height*(.06+(i%11)*.08)}" width="${width*.04}" height="${height*.03}" rx="3" fill="#2A2A2A"/>`).join('') : '';
 const shapes = layout.decor.map((shape) => {
  const x = shape.x * width, y = shape.y * height, w = shape.w * width, h = shape.h * height;
  const style = `fill="${resolve(shape.fill)}" stroke="${resolve(shape.stroke)}" stroke-width="${shape.line ?? 0}" opacity="${shape.opacity ?? 1}"`;
  return shape.circle
   ? `<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${w/2}" ry="${h/2}" ${style}/>`
   : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${shape.radius ?? 0}" ${style}/>`;
 }).join('');
 const writes = layout.text.map((line) => {
  const value = values[line.value];
  if (!value) return '';
  const language = new Intl.Segmenter('ko', {granularity:'grapheme'});
  const letters = [...language.segment(value)].map((item) => item.segment);
  const columns = Math.max(1, Math.floor(width * (line.width ?? .9) / line.px));
  const count = Math.min(line.value === 'title' ? 2 : 1, Math.ceil(letters.length / columns));
  const anchor = line.x === undefined ? 'middle' : 'start';
  return Array.from({length:count}, (_, i) => {
   const more = i === count-1 && letters.length > count*columns;
   const text = letters.slice(i*columns, (i+1)*columns - Number(more)).join('') + (more ? '…' : '');
   return `<text x="${(line.x ?? .5)*width}" y="${line.y*height+line.px*(.84+i*1.15)}" text-anchor="${anchor}" font-family="${escape(fontFamilies.gothic)}" font-size="${line.px}" fill="${resolve(line.color)}" opacity="${line.opacity ?? 1}">${escape(text)}</text>`;
  }).join('');
 }).join('');
 return perforations + shapes + writes;
}

function photoMotion(motion: Clip['motion'], seconds: number, width: number, height: number): string {
 if (!motion || motion === 'none') return 'null';
 const progress = `min(1,on/${Math.max(1, Math.round(seconds * 30) - 1)})`;
 const zoom = motion === 'zoomIn' ? `1+0.14*${progress}` : motion === 'zoomOut' ? `1+0.14*(1-${progress})` : '1.14';
 const shift = `0.07*(1-2*${progress})`;
 const x = motion === 'panLeft' ? shift : motion === 'panRight' ? `-(${shift})` : '0';
 const y = motion === 'panUp' ? shift : motion === 'panDown' ? `-(${shift})` : '0';
 return `zoompan=z='${zoom}':x='iw/2-iw*(0.5+${x})/zoom':y='ih/2-ih*(0.5+${y})/zoom':d=1:s=${width}x${height}:fps=30`;
}
export async function renderTimeline(t:Timeline, sources:Record<string,Source>, dir:string, progress:(n:number)=>Promise<void>, cancelled:()=>Promise<boolean>) {
 await mkdir(dir,{recursive:true,mode:0o700});
 const emojiImages = await loadEmojiAssets();
 const emojiAt = (emoji: string, left: number, top: number, size: number) =>
  emojiImages.has(emoji) ? `<image x="${left}" y="${top}" width="${size}" height="${size}" href="data:image/png;base64,${emojiImages.get(emoji)}"/>` : '';
 const [w,h]=t.aspect==='landscape'?[1920,1080]:[1080,1920];
 const segments:{file:string;seconds:number;transition:string}[]=[];
 const run=async(args:string[])=>{
  if(await cancelled()) throw Error('CANCELLED');
  await new Promise<void>((resolve,reject)=>{
   const p=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-filter_threads','1','-filter_complex_threads','1',...args],{cwd:dir,stdio:['ignore','ignore','pipe']});
   let error='';p.stderr.on('data',(b)=>{error=(error+b.toString()).slice(-4000);});
   const timeout=setTimeout(()=>p.kill('SIGKILL'),10*60*1000);
   let checking=false;
   const interval=setInterval(async()=>{if(checking)return;checking=true;try{if(await cancelled())p.kill('SIGTERM');}catch{p.kill('SIGTERM');}finally{checking=false;}},1000);
   p.on('error',(e)=>{clearTimeout(timeout);clearInterval(interval);reject(e);});
   p.on('close',(code)=>{clearTimeout(timeout);clearInterval(interval);code===0?resolve():reject(new Error(`RENDER_FAILED: ${error}`));});
  });
 };
 function words(value:string|undefined, font:string, size:number, y:number|'center', color='white', bg:Background='dim', x=0.5, pin=false) {
  if(!value)return '';
  const columns=Math.max(1,Math.floor(w*.9/size));
  const letters=[...new Intl.Segmenter('ko',{granularity:'grapheme'}).segment(value)].map(x=>x.segment);
  const lines=Array.from({length:Math.ceil(letters.length/columns)},(_,i)=>letters.slice(i*columns,(i+1)*columns).join(''));
  const top=y==='center'?(h-lines.length*size*1.25)/2:h*y;
  const family=fontFamilies[font] ?? fontFamilies.gothic;
  const [boxColor, boxOpacity] = backgrounds[bg];
  const anchor = Math.max(w*.06, Math.min(w*.94,w*x));
  // Pango/fontconfig provide Korean shaping and color-emoji fallback. User text
  // is escaped SVG text only, never markup, a URL or an FFmpeg expression.
  return lines.map((line,i)=>{
   const yy=top+i*size*1.25;
   const n=[...new Intl.Segmenter('ko',{granularity:'grapheme'}).segment(line)].length;
   const hasPin=pin && i===0;
   const boxW=Math.min(w*.94,n*size+24+(hasPin?size:0));
   const center = Math.max(boxW / 2, Math.min(w - boxW / 2, anchor));
   return `${boxOpacity?`<rect x="${center-boxW/2}" y="${yy}" width="${boxW}" height="${size*1.25}" fill="${boxColor}" opacity="${boxOpacity}"/>`:''}${hasPin?emojiAt('📍',center-boxW/2+6,yy+size*.08,size):''}<text x="${center+(hasPin?size*.48:0)}" y="${yy+size}" text-anchor="middle" font-family="${escape(family)}, Noto Color Emoji" font-size="${size}" fill="${color}">${escape(line)}</text>`;
  }).join('');
 }
 // Thread counts are fixed per input and for the encoder: FFmpeg's defaults follow the host's
 // core count and exceed the worker's process limit on large hosts (QA-06).
 const input=['-threads','1'];
 const encoding=['-threads','2','-c:v','libx264','-preset','veryfast','-crf','21','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','160k','-ar','48000','-ac','2','-map_metadata','-1','-movflags','+faststart'];
 async function segment(scene:Scene, clips:Clip[], rects:number[][], seconds:number, caption:string, transition:string, sceneOffset=0) {
  const index=segments.length,file=`segment-${index}.mp4`;
  const args:string[]=[];const filters:string[]=[];
  const template = scene.mode === 'split' ? scene.template : undefined;
  const title = titleStyles.find((style) => style.id === scene.titleStyle) ?? titleStyles[0];
  const titleBg = scene.titleStyle ? title.bg : '#FDEDEB';
  const titleLayout: TitleLayout = titleLayouts[title.id];
  const background = scene.kind==='title' ? titleBg : template?.bg ?? '#000';
  const hexColor = (color: string) => '0x'+(color.length===4 ? [...color.slice(1)].map((ch)=>ch+ch).join('') : color.slice(1));
  for(const c of clips) {
   args.push(...input);
   if(c.kind==='photo')args.push('-loop','1','-framerate','30');
   else args.push('-ss',String(c.startSec));
   args.push('-t',String(seconds * (c.speed ?? 1)),'-i',sources[c.itemId].path);
  }
  const base=clips.length;
  args.push(...input,'-f','lavfi','-i',`color=c=${hexColor(background)}:s=${w}x${h}:r=30:d=${seconds}`,...input,'-f','lavfi','-i',`anullsrc=r=48000:cl=stereo:d=${seconds}`);
  filters.push(`[${base}:v]setsar=1[bg0]`);
  let canvas='bg0';
  let nextInput = base+2;
  if (scene.titlePhotoId && titleLayout.photo && !scene.endCard) {
   const [left, top, width, height] = titleLayout.photo;
   const photoWidth = Math.round(w * width / 2) * 2;
   const photoHeight = Math.round(h * height / 2) * 2;
   args.push(...input, '-loop', '1', '-framerate', '30', '-t', String(seconds), '-i', sources[scene.titlePhotoId].path);
   filters.push(`[${nextInput++}:v]scale=${photoWidth}:${photoHeight}:force_original_aspect_ratio=increase,crop=${photoWidth}:${photoHeight},setsar=1[titlephoto]`);
   filters.push(`[${canvas}][titlephoto]overlay=${Math.round(left*w)}:${Math.round(top*h)}[titlebg]`);
   canvas='titlebg';
  }
  for(const [i,c] of clips.entries()) {
   const r=rects[i];
   const outerW=Math.max(2,Math.floor(r[2]*w/2)*2),outerH=Math.max(2,Math.floor(r[3]*h/2)*2);
   const x=Math.floor(r[0]*w/2)*2,y=Math.floor(r[1]*h/2)*2;
   const edge = template?.look ? Math.max(2, Math.floor(Math.min(outerW,outerH)*.028/2)*2) : 0;
   const bottom = template?.look === 'polaroid' ? Math.round(outerH*.14/2)*2 : edge;
   const cw = outerW - 2*edge, ch = outerH - edge - bottom;
   const crop=c.frame.crop;
   const color=filterGraphs[c.filter] ? ','+filterGraphs[c.filter] : '';
   const cut=crop?`,crop=iw*${crop.w}:ih*${crop.h}:iw*${crop.x}:ih*${crop.y}`:'';
   const source=`[${i}:v]setpts=(PTS-STARTPTS)/${c.speed ?? 1},fps=30${cut}${color}`;
   if(c.frame.fit==='contain' && c.frame.bg==='blur') {
    filters.push(`${source},split=2[b${i}][f${i}]`);
    filters.push(`[b${i}]scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch},boxblur=20:2[bk${i}]`);
    filters.push(`[f${i}]scale=${cw}:${ch}:force_original_aspect_ratio=decrease[fg${i}]`);
    filters.push(`[bk${i}][fg${i}]overlay=(W-w)/2:(H-h)/2,${photoMotion(c.motion, seconds, cw, ch)},setsar=1[v${i}]`);
   } else {
    const fit=c.frame.fit==='fill'?`scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch}`:`scale=${cw}:${ch}:force_original_aspect_ratio=decrease,pad=${cw}:${ch}:(ow-iw)/2:(oh-ih)/2:color=${c.frame.bg==='white'?'white':'black'}`;
    filters.push(`${source},${fit},${photoMotion(c.motion, seconds, cw, ch)},setsar=1[v${i}]`);
   }
   const angle = template?.rots?.[i] ?? 0;
   let layer = `v${i}`;
   if (edge || angle) {
    const frame = edge ? `pad=${outerW}:${outerH}:${edge}:${edge}:color=white,` : '';
    const rotate = angle ? `,rotate=${angle}*PI/180:ow=rotw(${angle}*PI/180):oh=roth(${angle}*PI/180):c=black@0` : '';
    filters.push(`[${layer}]${frame}format=rgba${rotate}[framed${i}]`);
    layer = `framed${i}`;
   }
   filters.push(`[${canvas}][${layer}]overlay=${x}+( ${outerW}-w)/2:${y}+( ${outerH}-h)/2:shortest=1[bg${i+1}]`);
   canvas=`bg${i+1}`;
  }
  const addOverlay = async (svgBody: string, start = 0, end = seconds, anim: Animation = 'none', fadeOut?: { start: number; duration: number }) => {
   if (!svgBody) return;
   const overlayIndex = nextInput++;
   const svg=`${dir}/overlay-${index}-${overlayIndex}.svg`,png=`${dir}/overlay-${index}-${overlayIndex}.png`;
   await writeFile(svg,`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${svgBody}</svg>`,{mode:0o600});
   await tool('rsvg-convert',['-o',png,svg]);
   args.push(...input,'-loop','1','-framerate','30','-t',String(seconds),'-i',png);
   const fadeIn = anim !== 'none' ? `,fade=t=in:st=${start}:d=0.32:alpha=1` : '';
   const fade = fadeOut ? `,fade=t=out:st=${fadeOut.start}:d=${fadeOut.duration}:alpha=1` : '';
   const offset = anim === 'up' ? `'${Math.round(h*.025)}*max(0,1-(t-${start})/.32)'` : '0';
   const scale = anim === 'pop' ? `,scale=w='trunc(iw*(.75+.25*min(1,max(0,(t-${start})/.32)))/2)*2':h='trunc(ih*(.75+.25*min(1,max(0,(t-${start})/.32)))/2)*2':eval=frame` : '';
   filters.push(`[${overlayIndex}:v]format=rgba${fadeIn}${fade}${scale}[ink${overlayIndex}]`);
   filters.push(`[${canvas}][ink${overlayIndex}]overlay=${anim==='pop'?'(W-w)/2:(H-h)/2':`0:${offset}`}:enable='gte(t,${start})*lt(t,${end})'[text${overlayIndex}]`);
   canvas=`text${overlayIndex}`;
  };
  if(scene.kind==='title') {
   await addOverlay(titleOverlay(scene, title, titleLayout, w, h));
  } else {
   const style = scene.captionStyle;
   const legacyY = scene.captionPosition==='top'?.1:scene.captionPosition==='center'?'center':.86;
   const captionY = style?.y ?? legacyY;
   const label = scene.placeLabel;
   const lines = scene.mode === 'split' ? scene.captionLines : clips[0]?.captionLines;
   const besideCaption = style && (lines ? lines.some((line)=>line.text.trim()) : Boolean(caption.trim())) ? style : undefined;
   const labelText = [scene.dateText, scene.placeText].filter(Boolean).join(' · ');
   const labelY = label?.pos==='top' ? (besideCaption && besideCaption.y<=.2 ? Math.min(.27,besideCaption.y+.07) : .06)
    : (besideCaption && besideCaption.y>=.70 ? Math.min(.93,besideCaption.y+.07) : .78);
   const labelOffset = scene.mode === 'split' ? 0 : sceneOffset;
   const fadeDuration = Math.min(scene.seconds, 0.4);
   const fadeAt = Math.min(2.5, scene.seconds - fadeDuration);
   const fadeStart = Math.max(0, fadeAt - labelOffset);
   const fadeEnd = fadeAt + fadeDuration - labelOffset;
   const labelEnd = label?.onlyAtStart ? Math.min(seconds, fadeEnd) : seconds;
   const fading = label?.onlyAtStart && labelEnd > fadeStart;
   const partialAlpha = label?.onlyAtStart ? Math.max(0, 1 - Math.max(0, labelOffset - fadeAt) / fadeDuration) : 1;
   const labelSvg = words(labelText,scene.fontId,32,labelY,label?.bg==='white'?'#191F28':'white',label?.bg ?? 'dim',.5,Boolean(label?.pin && scene.placeText));
   if (labelEnd > 0 && labelSvg) await addOverlay(
    `<g opacity="${partialAlpha}">${labelSvg}</g>`, 0, labelEnd, labelOffset === 0 ? label?.anim : undefined,
    fading ? { start: fadeStart, duration: fadeEnd - fadeStart } : undefined);
   const font=style?.fontId ?? scene.fontId;
   const color=style ? captionColors[style.color] : 'white';
   const bg=style?.bg ?? 'dim';
   if (lines) {
    for (const line of lines) await addOverlay(words(line.text,font,style?.px ?? 48,captionY,color,bg,style?.x),line.from,line.to,style?.anim);
   } else await addOverlay(words(caption,font,style?.px ?? 48,captionY,color,bg,style?.x),0,seconds,style?.anim);
   const icons = scene.mode === 'split' ? scene.stickers : clips[0]?.stickers;
   await addOverlay(icons?.map((icon)=>emojiAt(icon.emoji,w*icon.x-icon.px/2,h*icon.y-icon.px/2,icon.px)).join('') ?? '');
  }
  const enter = `min(1,max(0,t/${Math.min(.5,seconds)}))`;
  const scaleBy: Record<string,string> = {
   zoom: `.70+.30*${enter}`, zoomOut: `1.30-.30*${enter}`, spin: `.62+.38*${enter}`,
   pop: `.78+.22*${enter}+sin(${enter}*PI)*.12`,
  };
  const scale = index > 0 ? scaleBy[transition] : undefined;
  if (scale) {
   const rotation = transition === 'spin' ? `,rotate=a='-28*PI/180*(1-${enter})':c=black@0` : '';
   filters.push(`[${canvas}]format=rgba${rotation},scale=w='trunc(${w}*(${scale})/2)*2':h='trunc(${h}*(${scale})/2)*2':eval=frame,setsar=1[incoming]`);
   filters.push(`[${base}:v][incoming]overlay=(W-w)/2:(H-h)/2:shortest=1,format=yuv420p[outv]`);
  } else filters.push(`[${canvas}]format=yuv420p[outv]`);
  // Input videos may be silent. Probe before selecting audio streams; preserve all available original audio.
  const audio:string[]=[];
  for(const [i,c] of clips.entries()) if(c.kind==='video' && t.originalSound !== 'mute') {
   const hasAudio=await new Promise<boolean>((resolve,reject)=>{const p=spawn('ffprobe',['-v','error','-select_streams','a','-show_entries','stream=index','-of','csv=p=0',sources[c.itemId].path]);let out='';p.stdout.on('data',b=>out+=b);p.on('error',reject);p.on('close',code=>code===0?resolve(!!out.trim()):reject(Error('PROBE_FAILED')));});
   if(hasAudio){filters.push(`[${i}:a]asetpts=PTS-STARTPTS,aresample=48000,atempo=${c.speed ?? 1},apad,atrim=duration=${seconds}[a${i}]`);audio.push(`[a${i}]`);}
  }
  if(audio.length)filters.push(`${audio.join('')}amix=inputs=${audio.length}:normalize=1,atrim=duration=${seconds}[outa]`);
  else filters.push(`[${base+1}:a]atrim=duration=${seconds}[outa]`);
  args.push('-filter_complex',filters.join(';'),'-map','[outv]','-map','[outa]','-t',String(seconds),...encoding,file);
  await run(args);segments.push({file,seconds,transition});
 }
 let done=0;
 for(const scene of t.scenes) {
  if(scene.kind==='title')await segment(scene,[],[],scene.seconds,'',scene.transition);
  else if(scene.mode==='split') await segment(scene,scene.clips,scene.template!.rects,scene.seconds,scene.caption,scene.transition);
  else {
   let offset=0;
   for(const [i,c] of scene.clips.entries()) {
    await segment(scene,[c],[[0,0,1,1]],c.seconds,c.caption,i===0?scene.transition:'none',offset);
    offset+=c.seconds;
   }
  }
  done+=scene.seconds;await progress(.85*done/t.totalSec);
 }
 const args=segments.flatMap(s=>[...input,'-i',s.file]);
 const filters:string[]=[];
 segments.forEach((s,i)=>{
  // Pad the original segment, whose frame rate is known. Padding an xfade
  // output can lose its frame-rate metadata and truncate later transitions.
  const next=segments[i+1];
  const pad=next && next.transition!=='none'?`,tpad=stop_mode=clone:stop_duration=${Math.min(.5,next.seconds)}`:'';
  filters.push(`[${i}:v]settb=AVTB,setpts=PTS-STARTPTS${pad}[v${i}]`);
  filters.push(`[${i}:a]asetpts=PTS-STARTPTS[a${i}]`);
 });
 let last='v0',elapsed=segments[0].seconds;
 for(let i=1;i<segments.length;i++) {
  const s=segments[i],next=`join${i}`;
  if(s.transition==='none')filters.push(`[${last}][v${i}]concat=n=2:v=1:a=0[${next}]`);
  else {
   const duration=Math.min(.5,s.seconds);
   filters.push(`[${last}][v${i}]xfade=transition=${transitions[s.transition]}:duration=${duration}:offset=${elapsed}[${next}]`);
  }
  elapsed+=s.seconds;last=next;
 }
 filters.push(`${segments.map((_,i)=>`[a${i}]`).join('')}concat=n=${segments.length}:v=0:a=1[audio]`);
 if (t.music) {
  const track = fileURLToPath(new URL(`../assets/vlog-music/${t.music.id}.wav`, import.meta.url));
  args.push(...input, '-stream_loop', '-1', '-t', String(t.totalSec), '-i', track);
  filters.push(`[${segments.length}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${musicVolumes[t.music.volume]},atrim=duration=${t.totalSec}[music]`);
  filters.push('[audio][music]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.97:level=false:latency=true[mixed]');
 }
 args.push('-filter_complex',filters.join(';'),'-map',`[${last}]`,'-map',t.music ? '[mixed]' : '[audio]','-t',String(t.totalSec),...encoding,'result.mp4');
 await run(args);await progress(.98);
 return `${dir}/result.mp4`;
}
