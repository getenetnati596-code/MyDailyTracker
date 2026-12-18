/* Firebase: email login + syncing the store's documents to users/{uid}/data/{docId} */
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut,sendPasswordResetEmail,sendEmailVerification} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {getFirestore,doc,getDoc,getDocs,setDoc,collection} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import * as store from './store.js';

const firebaseConfig={
  apiKey:"AIzaSyCw1QVwy7orsUixUIcvdfNO7jeRCRSfdbc",
  authDomain:"my-tracker-5be8e.firebaseapp.com",
  projectId:"my-tracker-5be8e",
  storageBucket:"my-tracker-5be8e.firebasestorage.app",
  messagingSenderId:"89227696664",
  appId:"1:89227696664:web:fbbea6ed7f4475782f416d"
};
const $=id=>document.getElementById(id),body=document.body;
const msg=(t,ok)=>{const m=$('authMsg');m.textContent=t;m.className='auth-msg'+(ok?' ok':'');};
const say=t=>{$('sync').textContent=t;};
const nice=c=>({'auth/invalid-credential':'Wrong email or password.','auth/user-not-found':'Wrong email or password.','auth/wrong-password':'Wrong email or password.','auth/email-already-in-use':'Could not create this account. If you already have one, sign in or use Forgot password.','auth/weak-password':'Password must be at least 6 characters.','auth/invalid-email':'That email does not look right.','auth/too-many-requests':'Too many tries. Wait a few minutes.','auth/network-request-failed':'No internet connection.'}[c]||'Something went wrong. Try again.');

const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
let uid=null,ru={},ready=false,busy=false,again=false,tm=null,mode='in',lastSend=0;

async function flush(){
  if(busy){again=true;return;}
  busy=true;again=false;
  try{
    await Promise.all(store.pending(ru).map(async([id,c])=>{await setDoc(doc(db,'users',uid,'data',id),{u:c.u,j:c.j});ru[id]=c.u;}));
    say('Synced');
  }catch(e){console.warn(e);say(e.code==='permission-denied'?'Sync blocked: update Firestore rules':'Not synced. Saved on this device');}
  busy=false;if(again)flush();
}
store.on('push',()=>{if(!ready)return;clearTimeout(tm);tm=setTimeout(()=>{tm=null;flush();},1200);});

async function migrate(){ /* first run on the new structure: bring over data saved by the old version */
  let best=null;
  try{const l=localStorage.getItem('tracker-v1-'+uid);if(l)best=JSON.parse(l);}catch(e){}
  try{const o=await getDoc(doc(db,'users',uid));if(o.exists()){const r=o.data(),j=JSON.parse(r.json);if(!best||(r.updatedAt||0)>(best.updatedAt||0))best=j;}}catch(e){}
  if(best)store.importLegacy(best);
}
async function pull(){
  try{
    const snap=await getDocs(collection(db,'users',uid,'data')),remote={};
    snap.forEach(d=>{const r=d.data();remote[d.id]={u:r.u,j:r.j};ru[d.id]=r.u;});
    const first=!snap.size&&store.isEmpty();
    store.merge(remote);
    if(first)await migrate();
    ready=true;flush();
  }catch(e){console.warn(e);say(e.code==='permission-denied'?'Sync blocked: update Firestore rules':'Not synced. Saved on this device');}
}
const vmsg=(t,ok)=>{const m=$('vMsg');m.textContent=t;m.className='auth-msg'+(ok?' ok':'');};
function enter(u){ /* a verified user: open the app and start syncing */
  body.classList.remove('booting','signed-out','unverified');
  uid=u.uid;$('who').textContent=u.email;say('Saved on this device');store.init(uid);pull();
}
onAuthStateChanged(auth,u=>{
  body.classList.remove('booting');ready=false;ru={};
  if(!u){uid=null;store.reset();body.classList.remove('unverified');body.classList.add('signed-out');$('who').textContent='';return;}
  if(!u.emailVerified){ /* nothing is loaded or synced until the email is verified */
    uid=null;store.reset();body.classList.remove('signed-out');body.classList.add('unverified');vmsg('');
    $('verifyText').textContent='We sent a link to '+u.email+'. Click it, then press the button below. Check your spam folder too.';return;}
  enter(u);
});
document.addEventListener('visibilitychange',()=>{
  if(!uid)return;
  if(document.hidden){if(tm){clearTimeout(tm);tm=null;flush();}}else pull();
});
setTimeout(()=>{if(body.classList.contains('booting')){body.classList.remove('booting');body.classList.add('signed-out');}},6000);

$('authForm').addEventListener('submit',async e=>{
  e.preventDefault();msg('');
  const em=$('email').value.trim(),pw=$('password').value;
  if(mode==='up'&&pw.length<10){msg('Use at least 10 characters for your password.');return;}
  try{
    if(mode==='in')await signInWithEmailAndPassword(auth,em,pw);
    else{const c=await createUserWithEmailAndPassword(auth,em,pw);lastSend=Date.now();try{await sendEmailVerification(c.user);vmsg('Verification email sent.',true);}catch(e2){vmsg(nice(e2.code));}}
  }catch(err){msg(nice(err.code));}
});
$('forgot').addEventListener('click',async e=>{
  e.preventDefault();const em=$('email').value.trim();
  if(!em){msg('Type your email first.');return;}
  try{await sendPasswordResetEmail(auth,em);}
  catch(err){if(['auth/network-request-failed','auth/too-many-requests','auth/invalid-email'].includes(err.code)){msg(nice(err.code));return;}}
  msg('If that email has an account, a reset link is on its way.',true); /* same answer whether or not the account exists */
});
$('authSwitch').addEventListener('click',()=>{
  mode=mode==='in'?'up':'in';const up=mode==='up';
  $('authHeading').textContent=up?'Create your account':'Welcome back';
  $('authSubmit').value=up?'Sign Up':'Sign In';
  $('authSwitch').textContent=up?'I already have an account':'Create an account';
  $('password').autocomplete=up?'new-password':'current-password';$('password').minLength=up?10:0;$('password').placeholder=up?'Password (10+ characters)':'Password';msg('');
});
$('logout').addEventListener('click',()=>signOut(auth));

/* email verification screen */
async function sendVerify(u){
  if(Date.now()-lastSend<30000){vmsg('Please wait 30 seconds before sending again.');return;}
  lastSend=Date.now();
  try{await sendEmailVerification(u);vmsg('Email sent. Check your inbox and spam folder.',true);}catch(e){vmsg(nice(e.code));}
}
$('vResend').addEventListener('click',()=>{if(auth.currentUser)sendVerify(auth.currentUser);});
$('vDone').addEventListener('click',async()=>{
  const u=auth.currentUser;if(!u)return;
  try{await u.reload();}catch(e){vmsg(nice(e.code));return;}
  if(!u.emailVerified){vmsg('Not verified yet. Open the link in your email first.');return;}
  try{await u.getIdToken(true);}catch(e){}
  enter(u);
});
$('vOut').addEventListener('click',()=>signOut(auth));
