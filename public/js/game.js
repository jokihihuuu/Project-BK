import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const $ = id => document.getElementById(id);
const player = JSON.parse(sessionStorage.getItem('cyberSmartPlayer') || 'null');
if (!player) location.href = '/#mulai';
$('playerLabel').textContent = player?.name?.toUpperCase() || 'PLAYER';

const intro=$('gameIntro'), play=$('playArea'), result=$('resultArea');
const video=$('cameraVideo'), canvas=$('gameCanvas'), stage=$('cameraStage');
const cursor=$('handCursor');
let handLandmarker=null, stream=null, cameraActive=false, running=false, paused=false, gameEnded=false;
let animationId=0, handFrame=0, lastDetect=0, renderer=null, scene=null, gameCamera=null;
let questions=[], answers=[], coins=0, boxes=0, score=0, remaining=300, lives=3, lane=1, objects=[], spawnClock=0, lastTime=0, lastDamageAt=0, endReason='WAKTU HABIS';
let action='run', actionUntil=0, quizOpen=false, currentQuestion=null, manualMode=false, reviewFilter='all';
let smoothedX=null, smoothedY=null, lastHandGesture=0, verticalGestureReady=true, lastVideoTime=-1, questionDeck=[], audioCtx=null, masterGain=null, soundEnabled=true, bgmTimer=null, bgmStep=0, fullscreenRequested=false;
const laneX=[-2.35,0,2.35], safeText=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mat=(color,roughness=.55,metalness=.08)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
let roadMat, laneMat, goldMat, pinkMat, cyanMat, darkMat;
let roadGroup, sceneryGroup, objectGroup, playerGlow;
let coinGeometry, boxGeometry;

async function loadQuestions(){
 const r=await fetch('/api/questions'); if(!r.ok)throw new Error('Pertanyaan tidak dapat dimuat.');
 questions=await r.json(); if(!questions.length)throw new Error('Bank pertanyaan PDF belum tersedia di database.'); questionDeck=[...questions].sort(()=>Math.random()-.5);
}
function initAudio(){
 if(!audioCtx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audioCtx=new AC();masterGain=audioCtx.createGain();masterGain.gain.value=.34;masterGain.connect(audioCtx.destination);}
 if(audioCtx.state==='suspended')audioCtx.resume();
}
function tone(freq,duration=.12,type='sine',volume=.18,when=0){
 if(!soundEnabled||!audioCtx||!masterGain)return;
 const o=audioCtx.createOscillator(),g=audioCtx.createGain(),start=audioCtx.currentTime+when;
 o.type=type;o.frequency.setValueAtTime(freq,start);g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),start+.018);g.gain.exponentialRampToValueAtTime(.0001,start+duration);o.connect(g);g.connect(masterGain);o.start(start);o.stop(start+duration+.04);
}
function kick(when=0){
 if(!soundEnabled||!audioCtx)return;const start=audioCtx.currentTime+when,o=audioCtx.createOscillator(),g=audioCtx.createGain();
 o.type='sine';o.frequency.setValueAtTime(115,start);o.frequency.exponentialRampToValueAtTime(42,start+.13);g.gain.setValueAtTime(.12,start);g.gain.exponentialRampToValueAtTime(.0001,start+.16);o.connect(g);g.connect(masterGain);o.start(start);o.stop(start+.18);
}
function sfx(name){
 if(!soundEnabled)return;initAudio();if(!audioCtx)return;
 if(name==='count'){tone(660,.18,'square',.16);}
 else if(name==='coin'){tone(880,.09,'sine',.2);tone(1320,.14,'sine',.16,.07);}
 else if(name==='box'){tone(523,.12,'triangle',.2);tone(784,.14,'triangle',.2,.12);tone(1046,.22,'triangle',.18,.25);}
 else if(name==='crash'){tone(125,.28,'sawtooth',.2);tone(75,.32,'triangle',.18,.08);tone(190,.12,'square',.08,.04);}
 else if(name==='correct'){tone(660,.13,'sine',.16);tone(880,.18,'sine',.16,.13);}
 else if(name==='wrong'){tone(220,.22,'triangle',.16);tone(165,.25,'triangle',.13,.18);}
 else if(name==='jump'){tone(440,.08,'sine',.1);tone(660,.12,'sine',.12,.06);}
 else if(name==='select'){tone(520,.07,'sine',.075);}
}
// Musik latar arcade ringan: melodi, bass, dan ketukan dibuat langsung melalui Web Audio API.
function startBgm(){
 stopBgm();if(!soundEnabled)return;initAudio();if(!audioCtx)return;
 const melody=[523.25,659.25,783.99,659.25,587.33,698.46,880,698.46,523.25,659.25,783.99,1046.5,880,783.99,698.46,659.25];
 const bass=[130.81,130.81,164.81,164.81,146.83,146.83,174.61,174.61];
 bgmTimer=setInterval(()=>{
  if(!running||paused||!soundEnabled||!audioCtx)return;
  const step=bgmStep%16;const now=audioCtx.currentTime;
  tone(melody[step],.19,'triangle',.075);
  if(step%2===0)tone(bass[(bgmStep>>1)%bass.length],.28,'sine',.065);
  if(step%4===0)kick();
  if(step%4===2)tone(2100,.035,'square',.018);
  bgmStep++;
 },240);
}
function stopBgm(){if(bgmTimer){clearInterval(bgmTimer);bgmTimer=null;}}
function setStatus(text,ok=false){
 const el=$('trackingStatus');el.innerHTML=`<i class="${ok?'online':''}"></i> ${text}`;
}
function init3D(){
 if(renderer){resize3D();return;}
 renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
 renderer.setSize(stage.clientWidth,stage.clientHeight,false);
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
 scene=new THREE.Scene();
 gameCamera=new THREE.PerspectiveCamera(57,stage.clientWidth/stage.clientHeight,.1,100);
 gameCamera.position.set(0,5.2,10.5);gameCamera.lookAt(0,1.1,-9);
 scene.add(new THREE.HemisphereLight(0xddeeff,0x302033,2.0));
 const sun=new THREE.DirectionalLight(0xffffff,2.7);sun.position.set(-4,10,7);scene.add(sun);
 const pinkLight=new THREE.PointLight(0xff4b9b,30,30);pinkLight.position.set(5,5,-12);scene.add(pinkLight);
 const blueLight=new THREE.PointLight(0x36d9ff,24,28);blueLight.position.set(-5,4,-20);scene.add(blueLight);
 roadMat=mat(0x20232d,.88);laneMat=new THREE.MeshStandardMaterial({color:0xf3e8d0,roughness:.6,transparent:true,opacity:.7});
 goldMat=new THREE.MeshStandardMaterial({color:0xffc928,metalness:.72,roughness:.2,emissive:0x8a5100,emissiveIntensity:.45});
 pinkMat=mat(0xff3f83,.34,.3);cyanMat=mat(0x29c9e8,.3,.25);darkMat=mat(0x252b3b,.72,.1);
 roadGroup=new THREE.Group();scene.add(roadGroup);
 const road=new THREE.Mesh(new THREE.PlaneGeometry(8.4,48),roadMat);road.rotation.x=-Math.PI/2;road.position.set(0,-.12,-15);roadGroup.add(road);
 const edgeMat=mat(0x5b5367,.45,.25);
 [-4.3,4.3].forEach(x=>{const rail=new THREE.Mesh(new THREE.BoxGeometry(.16,.22,48),edgeMat);rail.position.set(x,-.02,-15);roadGroup.add(rail);});
 for(let z=-37;z<7;z+=3.1){
  [-1.4,1.4].forEach(x=>{const dash=new THREE.Mesh(new THREE.BoxGeometry(.055,.025,1.25),laneMat);dash.position.set(x,-.095,z);roadGroup.add(dash);});
 }
 sceneryGroup=new THREE.Group();scene.add(sceneryGroup);
 const buildingMats=[mat(0x332c48),mat(0x4a314e),mat(0x263e55),mat(0x59405a)];
 for(let i=0;i<22;i++){
  const side=i%2===0?-1:1,z=-36+(i/2)*-3.2,h=2.5+Math.random()*7,w=1.4+Math.random()*1.8;
  const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,2.2),buildingMats[i%buildingMats.length]);
  b.position.set(side*(5.6+Math.random()*2),h/2-0.08,z);sceneryGroup.add(b);
  for(let wy=0;wy<Math.floor(h/1.25);wy++)for(let wx=0;wx<2;wx++){
   const win=new THREE.Mesh(new THREE.PlaneGeometry(.22,.32),new THREE.MeshBasicMaterial({color:Math.random()>.45?0xffd77b:0x5ccde9}));
   win.position.set(b.position.x+(wx-.5)*.48, .35+wy*1.1,z+1.12);win.rotation.y=side===-1?Math.PI/2:-Math.PI/2;sceneryGroup.add(win);
  }
 }
 // Portal-like tunnel frame adds depth and a clear vanishing point.
 for(let z=-33;z<2;z+=13){
  const frameMat=mat(0x65728c,.4,.55);
  const left=new THREE.Mesh(new THREE.BoxGeometry(.22,4.7,.25),frameMat);left.position.set(-4.05,2.25,z);scene.add(left);roadGroup.add(left);
  const right=left.clone();right.position.x=4.05;roadGroup.add(right);
  const top=new THREE.Mesh(new THREE.BoxGeometry(8.2,.22,.25),frameMat);top.position.set(0,4.55,z);roadGroup.add(top);
 }
 objectGroup=new THREE.Group();scene.add(objectGroup);
 coinGeometry=new THREE.TorusGeometry(.36,.12,10,24);
 boxGeometry=new THREE.BoxGeometry(.85,.85,.85);
 const glowGeo=new THREE.CircleGeometry(.78,32);
 const glow=new THREE.Mesh(glowGeo,new THREE.MeshBasicMaterial({color:0xffd52e,transparent:true,opacity:.22,side:THREE.DoubleSide}));
 glow.rotation.x=-Math.PI/2;glow.position.y=-.07;glow.position.z=2.7;scene.add(glow);playerGlow=glow;
 resize3D();
}
function resize3D(){
 if(!renderer||!stage)return;const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
 renderer.setSize(w,h,false);gameCamera.aspect=w/h;gameCamera.updateProjectionMatrix();
}
window.addEventListener('resize',resize3D);
$('startCamera').addEventListener('click',()=>startGame(true));
$('startManual').addEventListener('click',()=>startGame(false));

async function startGame(useCamera){
 $('startCamera').disabled=true;$('startManual').disabled=true;initAudio();
 try{
  await loadQuestions();
  if(useCamera){
   if(!navigator.mediaDevices?.getUserMedia)throw new Error('Browser tidak mendukung kamera. Gunakan Chrome atau Edge melalui localhost.');
   // 640x480 memberi hand tracking yang cukup jelas tanpa membebani laptop seperti 1280x720.
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}},audio:false});
   video.srcObject=stream;await video.play();setStatus('MEMUAT HAND TRACKING...',false);
   const visionModule=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14');
   const vision=await visionModule.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
   const model='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
   try{
    handLandmarker=await visionModule.HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:model,delegate:'GPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.55,minHandPresenceConfidence:.5,minTrackingConfidence:.5});
   }catch(gpuError){
    console.warn('GPU hand tracking tidak tersedia, mencoba CPU.',gpuError);
    handLandmarker=await visionModule.HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:model,delegate:'CPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.55,minHandPresenceConfidence:.5,minTrackingConfidence:.5});
   }
   cameraActive=true;manualMode=false;setStatus('TUNJUKKAN SATU TANGAN KE KAMERA',false);startHandLoop();
  }else{
   manualMode=true;video.style.display='none';cursor.classList.add('hidden');setStatus('MODE MANUAL · KEYBOARD AKTIF',true);
  }
  intro.classList.add('hidden');play.classList.remove('hidden');init3D();resetGame();try{if(!document.fullscreenElement&&play.requestFullscreen){await play.requestFullscreen();fullscreenRequested=true;play.classList.add('is-fullscreen');}}catch(fsErr){console.info('Fullscreen tidak tersedia:',fsErr.message);}await countdown();
  running=true;lastTime=performance.now();animationId=requestAnimationFrame(loop);startBgm();
 }catch(err){
  console.error(err);alert('Belum bisa memulai permainan. '+err.message+'\n\nPeriksa izin kamera dan koneksi internet. Kamu juga bisa mencoba mode manual.');
  stopCamera();$('startCamera').disabled=false;$('startManual').disabled=false;
 }
}
function resetGame(){
 coins=0;boxes=0;score=0;remaining=300;lives=3;lastDamageAt=0;endReason='WAKTU HABIS';lane=1;objects=[];answers=[];spawnClock=0;action='run';
 if(objectGroup)objectGroup.clear();updateHud();
}
async function countdown(){
 const el=$('countdownOverlay');el.classList.remove('hidden');
 for(let n=3;n>=1;n--){$('countdownNumber').textContent=n;sfx('count');await new Promise(r=>setTimeout(r,850));}
 el.classList.add('hidden');
}
function updateHud(){
 $('timer').textContent=`${String(Math.floor(remaining/60)).padStart(2,'0')}:${String(Math.ceil(remaining%60)).padStart(2,'0')}`;
 $('score').textContent=score.toLocaleString('id-ID');$('coinCount').textContent=coins;$('boxCount').textContent=boxes;const lifeEl=$('lifeCount');if(lifeEl){lifeEl.textContent='♥ '.repeat(lives)+'♡ '.repeat(3-lives);lifeEl.setAttribute('aria-label',`${lives} dari 3 nyawa tersisa`);}
}
function loop(now){
 if(!running||paused||gameEnded)return;
 const dt=Math.min((now-lastTime)/1000,.04);lastTime=now;remaining=Math.max(0,remaining-dt);
 spawnClock+=dt;if(spawnClock>1.05){spawnObject();spawnClock=0;}
 updateObjects(dt,now);animate3D(now);updateHud();
 if(remaining<=0){endReason='WAKTU HABIS';finishGame();return;}if(lives<=0){endReason='NYAWA HABIS';finishGame();return;}
 animationId=requestAnimationFrame(loop);
}
function createCoin(){
 const g=new THREE.Group();const coin=new THREE.Mesh(coinGeometry,goldMat);g.add(coin);
 const inner=new THREE.Mesh(new THREE.CircleGeometry(.22,20),new THREE.MeshStandardMaterial({color:0xffef9c,metalness:.55,roughness:.25,side:THREE.DoubleSide}));inner.position.z=.025;g.add(inner);
 return g;
}
function createMysteryBox(){
 const g=new THREE.Group();const cube=new THREE.Mesh(boxGeometry,goldMat);g.add(cube);
 const edge=new THREE.LineSegments(new THREE.EdgesGeometry(boxGeometry),new THREE.LineBasicMaterial({color:0xffffff,linewidth:2}));g.add(edge);
 const question=new THREE.Sprite(new THREE.SpriteMaterial({map:createTextTexture('?'),transparent:true}));question.scale.set(.48,.58,1);question.position.z=.48;g.add(question);
 const aura=new THREE.Mesh(new THREE.SphereGeometry(.72,16,12),new THREE.MeshBasicMaterial({color:0xffd12d,transparent:true,opacity:.12,wireframe:true}));g.add(aura);
 return g;
}
function createTextTexture(text){
 const c=document.createElement('canvas');c.width=128;c.height=128;const x=c.getContext('2d');
 x.fillStyle='#7b4300';x.font='900 100px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(text,64,67);
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
function createObstacle(type){
 const g=new THREE.Group();
 if(type==='low'){
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.7,.8,.55),pinkMat);body.position.y=.42;g.add(body);
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(1.72,.13,.57),mat(0xffd85c,.45,.2));stripe.position.y=.57;g.add(stripe);
  [-.58,.58].forEach(x=>{const foot=new THREE.Mesh(new THREE.BoxGeometry(.16,.35,.55),darkMat);foot.position.set(x,.17,0);g.add(foot);});
 }else{
  const beam=new THREE.Mesh(new THREE.BoxGeometry(1.9,.28,.45),cyanMat);beam.position.y=2.05;g.add(beam);
  [-.8,.8].forEach(x=>{const post=new THREE.Mesh(new THREE.BoxGeometry(.16,2.1,.45),darkMat);post.position.set(x,1.02,0);g.add(post);});
 }
 return g;
}
function spawnObject(){
 const laneNo=Math.floor(Math.random()*3),roll=Math.random();let type,q=null,mesh;
 if(roll<.17&&boxes+objects.filter(o=>o.type==='box'&&!o.hit).length<10&&questionDeck.length){
  type='box';q=questionDeck.shift();mesh=createMysteryBox();
 }else if(roll<.53){type='coin';mesh=createCoin();}
 else{type=Math.random()<.5?'low':'high';mesh=createObstacle(type);}
 mesh.position.set(laneX[laneNo],type==='coin'?1.45:(type==='box'?1.15:0),-34);
 objectGroup.add(mesh);objects.push({type,lane:laneNo,z:-34,hit:false,q,mesh,phase:Math.random()*Math.PI*2});
}
function updateObjects(dt,now){
 for(const o of objects){
  o.z+=dt*10.8;o.mesh.position.z=o.z;
  if(o.type==='coin'){o.mesh.position.y=1.48+Math.sin(now*.004+o.phase)*.16;o.mesh.rotation.y=now*.003+o.phase;}
  if(o.type==='box'){o.mesh.position.y=1.2+Math.sin(now*.003+o.phase)*.18;o.mesh.rotation.y=Math.sin(now*.0015+o.phase)*.24;}
  if(!o.hit&&o.z>2.0&&o.z<3.15&&o.lane===lane){
   if(o.type==='coin'){o.hit=true;coins++;score+=10;sfx('coin');flashHint('+10 KOIN ✨');}
   else if(o.type==='box'){o.hit=true;boxes++;score+=25;sfx('box');openQuestion(o.q);}
   else if((o.type==='low'&&action!=='jump')||(o.type==='high'&&action!=='slide')){
    o.hit=true;score=Math.max(0,score-15);
    const now=performance.now();
    if(now-lastDamageAt>1250){lives=Math.max(0,lives-1);lastDamageAt=now;}
    sfx('crash');updateHud();flashHint(lives>0?`DUARR! NYAWA TERSISA ${lives} ♥`:'DUARR! NYAWA HABIS!');
   }
   else{o.hit=true;flashHint('BERHASIL MENGHINDAR!');}
  }
 }
 objects=objects.filter(o=>{if(o.z>6||o.hit){objectGroup.remove(o.mesh);disposeObject(o.mesh);return false;}return true;});
 if(performance.now()>actionUntil)action='run';
}
function disposeObject(g){g.traverse(o=>{if(o.geometry&&o.geometry!==coinGeometry&&o.geometry!==boxGeometry)o.geometry.dispose();if(o.material&&o.material!==goldMat&&o.material!==pinkMat&&o.material!==cyanMat&&o.material!==darkMat){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});}
function animate3D(now){
 if(!renderer)return;
 // Lane indicator glides instead of snapping, making lane changes feel more physical.
 const targetX=laneX[lane];playerGlow.position.x+=(targetX-playerGlow.position.x)*.16;
 playerGlow.material.opacity=action==='jump'?.38:.2;
 if(action==='jump')playerGlow.position.y=.06+Math.sin(now*.018)*.18;else if(action==='slide')playerGlow.position.y=-.02;
 sceneryGroup.position.z=(now*.002)%6;
 renderer.render(scene,gameCamera);
}
function openQuestion(q){
 if(!q||quizOpen)return;currentQuestion=q;quizOpen=true;paused=true;stopBgm();cancelAnimationFrame(animationId);
 $('quizCategory').textContent=q.category;$('quizPrompt').textContent=q.prompt;
 $('quizOptions').innerHTML=q.options.map((opt,i)=>`<button type="button" data-option="${String.fromCharCode(65+i)}"><b>${String.fromCharCode(65+i)}.</b> ${safeText(opt)}</button>`).join('');
 $('quizFeedback').classList.add('hidden');$('quizInstruction').classList.remove('hidden');$('quizOptions').classList.remove('hidden');$('quizModal').classList.remove('hidden');
 $('quizOptions').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>answerQuestion(b.dataset.option),{once:true}));
}
function answerQuestion(option){
 if(!currentQuestion)return;
 const correct=option===currentQuestion.correctOption;
 answers.push({questionId:currentQuestion.id,category:currentQuestion.category,prompt:currentQuestion.prompt,options:currentQuestion.options,selectedOption:option,selectedText:currentQuestion.options[option.charCodeAt(0)-65],correctOption:currentQuestion.correctOption,correctText:currentQuestion.options[currentQuestion.correctOption.charCodeAt(0)-65],explanation:currentQuestion.explanation,motivation:currentQuestion.motivation||'',isCorrect:correct});
 // Skor dihitung di belakang layar. Benar/salah dan pembahasan baru dibuka saat Game Over.
 score+=correct?50:0;sfx('select');
 $('feedbackTitle').textContent='✓ JAWABAN TERSIMPAN!';
 $('feedbackExplanation').textContent='Terima kasih! Jawabanmu sudah dicatat. Kamu akan melihat hasil, kunci jawaban, dan pembahasannya setelah permainan berakhir.';
 
 $('quizOptions').querySelectorAll('button').forEach(b=>{b.disabled=true;b.classList.remove('answer-correct','answer-wrong');if(b.dataset.option===option)b.classList.add('answer-selected');});
 $('quizInstruction').classList.add('hidden');$('quizFeedback').classList.remove('hidden');
 $('continueGame').onclick=()=>{
  currentQuestion=null;quizOpen=false;$('quizModal').classList.add('hidden');
  setStatus('JAWABAN TERSIMPAN · LANJUTKAN!',cameraActive);paused=false;lastTime=performance.now();animationId=requestAnimationFrame(loop);startBgm();
 };
}
let hintTimer=0;
function flashHint(text){$('stageHint').textContent=text;clearTimeout(hintTimer);hintTimer=setTimeout(()=>$('stageHint').textContent='ARAHKAN TANGAN · KURSOR MENGIKUTI TELUNJUK',1000);}
function moveTo(target){const next=Math.max(0,Math.min(2,target));if(next!==lane){lane=next;flashHint(['JALUR KIRI','JALUR TENGAH','JALUR KANAN'][lane]);}}
function move(dir){moveTo(lane+dir);}
function jump(){action='jump';actionUntil=performance.now()+850;sfx('jump');flashHint('LOMPAT!');}
function slide(){action='slide';actionUntil=performance.now()+850;flashHint('SLIDE!');}
window.addEventListener('keydown',e=>{
 if(!running||paused)return;
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))e.preventDefault();
 if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1);
 if(e.key==='ArrowUp'||e.key===' ')jump();if(e.key==='ArrowDown')slide();
});

// Hand tracking: palm center chooses lane; index fingertip is rendered as the visible cursor.
function startHandLoop(){
 if(!cameraActive||!handLandmarker)return;
 const detect=now=>{
  if(!cameraActive)return;
  if(video.readyState>=2&&now-lastDetect>42&&video.currentTime!==lastVideoTime){
   lastDetect=now;lastVideoTime=video.currentTime;
   try{const result=handLandmarker.detectForVideo(video,now);handleHand(result);}catch(e){console.warn('Hand tracking frame failed:',e);}
  }
  handFrame=requestAnimationFrame(detect);
 };
 handFrame=requestAnimationFrame(detect);
}
function handleHand(result){
 const landmarks=result.landmarks?.[0];
 if(!landmarks||landmarks.length<21){
  cursor.classList.add('hidden');setStatus('TANGAN BELUM TERDETEKSI · TUNJUKKAN TELAPAK',false);smoothedX=null;smoothedY=null;return;
 }
 const tip=landmarks[8],palm=[landmarks[0],landmarks[5],landmarks[9],landmarks[13],landmarks[17]];
 const rawX=1-(palm.reduce((s,p)=>s+p.x,0)/palm.length),rawY=palm.reduce((s,p)=>s+p.y,0)/palm.length;
 const alpha=.32;
 smoothedX=smoothedX===null?rawX:smoothedX+(rawX-smoothedX)*alpha;
 // The stage is wider than many laptop webcams. Compensate for object-fit:cover cropping.
 const stageAR=stage.clientWidth/Math.max(1,stage.clientHeight);
 const videoAR=(video.videoWidth||4)/(video.videoHeight||3);
 let cursorX=1-tip.x,cursorY=tip.y;
 if(stageAR>videoAR){const visibleH=videoAR/stageAR,cropY=(1-visibleH)/2;cursorY=(cursorY-cropY)/visibleH;}
 else if(stageAR<videoAR){const visibleW=stageAR/videoAR,cropX=(1-visibleW)/2;cursorX=(cursorX-cropX)/visibleW;}
 cursorX=Math.max(0,Math.min(1,cursorX));cursorY=Math.max(0,Math.min(1,cursorY));
 smoothedY=smoothedY===null?cursorY:smoothedY+(cursorY-smoothedY)*alpha;
 cursor.style.left=`${cursorX*100}%`;cursor.style.top=`${cursorY*100}%`;cursor.classList.remove('hidden');
 setStatus('HAND DETECTED · GERAKKAN TANGAN',true);
 const now=performance.now();
 if(now-lastHandGesture>260){
  // Absolute palm zones are easier to learn than measuring body movement.
  const target=smoothedX<.34?0:(smoothedX>.66?2:1);
  if(target!==lane){moveTo(target);lastHandGesture=now;}
 }
 // Vertical gesture uses the palm center. Return to the middle band before another action.
 if(smoothedY>.34&&smoothedY<.66)verticalGestureReady=true;
 if(verticalGestureReady&&now-lastHandGesture>330){
  if(smoothedY<.28){jump();verticalGestureReady=false;lastHandGesture=now;}
  else if(smoothedY>.74){slide();verticalGestureReady=false;lastHandGesture=now;}
 }
}

$('fullscreenBtn').addEventListener('click',async()=>{try{if(!document.fullscreenElement){await play.requestFullscreen();play.classList.add('is-fullscreen');}else{await document.exitFullscreen();play.classList.remove('is-fullscreen');}}catch(e){flashHint('FULLSCREEN TIDAK DIDUKUNG BROWSER');}});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)play.classList.remove('is-fullscreen');else if(running)play.classList.add('is-fullscreen');setTimeout(resize3D,100);});
function toggleSound(){soundEnabled=!soundEnabled;const label=soundEnabled?'🔊 SUARA':'🔇 SENYAP';$('soundToggle').textContent=label;$('gameSoundToggle').textContent=label;$('soundToggle').setAttribute('aria-pressed',String(soundEnabled));$('gameSoundToggle').setAttribute('aria-pressed',String(soundEnabled));if(soundEnabled){initAudio();if(running&&!paused)startBgm();}else stopBgm();}
$('soundToggle').addEventListener('click',toggleSound);$('gameSoundToggle').addEventListener('click',toggleSound);
$('pauseBtn').addEventListener('click',()=>{
 if(!running||gameEnded)return;paused=!paused;$('pauseBtn').textContent=paused?'LANJUT':'PAUSE';
 if(paused){cancelAnimationFrame(animationId);stopBgm();}else{lastTime=performance.now();animationId=requestAnimationFrame(loop);startBgm();}
});
$('endBtn').addEventListener('click',()=>{if(confirm('Akhiri permainan sekarang? Hasil yang sudah didapat tetap akan dihitung.')){endReason='DIHENTIKAN PEMAIN';finishGame();}});
function stopCamera(){
 cameraActive=false;cancelAnimationFrame(handFrame);stopBgm();
 if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
 if(handLandmarker){handLandmarker.close();handLandmarker=null;}
 cursor.classList.add('hidden');
}
function finishGame(){
 if(gameEnded)return;gameEnded=true;running=false;paused=true;cancelAnimationFrame(animationId);stopBgm();stopCamera();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});play.classList.remove('is-fullscreen');
 play.classList.add('hidden');result.classList.remove('hidden');
 const correct=answers.filter(a=>a.isCorrect).length,wrong=answers.length-correct;
 $('resultGreeting').textContent=`Hebat, ${player.name}! ${endReason==='NYAWA HABIS'?'Tiga nyawamu sudah habis.':endReason==='DIHENTIKAN PEMAIN'?'Permainan dihentikan.':'Waktu permainan selama 5 menit sudah selesai.'} Berikut hasil permainanmu.`;
 $('finalCoins').textContent=coins;$('finalBoxes').textContent=boxes;$('finalCorrect').textContent=correct;$('finalWrong').textContent=wrong;$('finalScore').textContent=score;renderReview('all');
}
function renderReview(filter){
 reviewFilter=filter;document.querySelectorAll('.review-tab').forEach(b=>b.classList.toggle('active',b.dataset.filter===filter));
 const list=answers.filter(a=>filter==='all'||(filter==='correct'?a.isCorrect:!a.isCorrect));
 $('answerReview').innerHTML=list.length?list.map((a,i)=>`<details open class="review-item ${a.isCorrect?'correct':'wrong'}"><summary>${a.isCorrect?'✓ BENAR':'✕ SALAH'} · ${safeText(a.category)} — ${safeText(a.prompt)}</summary><div class="review-content"><p><b>Jawabanmu:</b> ${a.selectedOption}. ${safeText(a.selectedText)}</p><p><b>Jawaban benar:</b> ${a.correctOption}. ${safeText(a.correctText)}</p><p><b>Pembahasan:</b> ${safeText(a.explanation)}</p><p><b>Pesan motivasi:</b> ${safeText(a.motivation||'Terus belajar menjadi pengguna media sosial yang bijak.')}</p></div></details>`).join(''):'<p class="muted">Belum ada jawaban pada kategori ini.</p>';
}
document.querySelectorAll('.review-tab').forEach(b=>b.addEventListener('click',()=>renderReview(b.dataset.filter)));
$('reflectionForm').addEventListener('submit',async e=>{
 e.preventDefault();if(answers.length===0&&!confirm('Kamu belum mendapatkan Mystery Box. Tetap kirim hasil dan refleksi?'))return;
 const btn=$('submitResult');btn.disabled=true;btn.textContent='MENGIRIM HASIL...';
 try{
  const payload={studentName:player.name,school:player.school,grade:player.grade,score,coins,collected:boxes,correctCount:answers.filter(a=>a.isCorrect).length,wrongCount:answers.filter(a=>!a.isCorrect).length,durationSeconds:Math.max(0,Math.round(300-remaining)),answers:answers.map(a=>({questionId:a.questionId,selectedOption:a.selectedOption})),reflections:[$('reflection1').value.trim(),$('reflection2').value.trim(),$('reflection3').value.trim()]};
  const r=await fetch('/api/submissions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await r.json();if(!r.ok)throw new Error(data.message||'Gagal menyimpan hasil.');
  $('reflectionForm').classList.add('hidden');$('thankYou').classList.remove('hidden');sessionStorage.removeItem('cyberSmartPlayer');
 }catch(err){alert(err.message);btn.disabled=false;btn.textContent='KIRIM HASIL & REFLEKSI ✓';}
});
window.addEventListener('beforeunload',()=>{stopCamera();if(renderer)renderer.dispose();});
