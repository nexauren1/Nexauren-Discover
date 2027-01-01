import {esc} from "../utils.js?v=20270101-startup-repair-2";
import {brand} from "../components.js?v=20270101-startup-repair-2";

export function renderAccount(path){
  const isRegister=path==="/register/";
  const isForgot=path==="/forgot-password/";
  const isWelcome=path==="/welcome/";
  const mode=isRegister?"register":isForgot?"reset":isWelcome?"welcome":"login";
  const title=isRegister?"Create your account":isForgot?"Reset your password":isWelcome?"Make Discover yours":"Welcome back";
  const intro=isRegister
    ?"Create a secure account to manage products you own."
    :isForgot
      ?"Enter the email address associated with your Firebase account."
      :isWelcome
        ?"Choose a few interests to shape your discovery experience."
        :"Sign in to manage your products in Owner Studio.";

  const fields=isWelcome
    ?'<div class="field"><label>Choose interests</label><div class="tag-list">'+["Technology","AI & Automation","Business","Design","Productivity","Education","Creative Tools"].map(x=>'<label class="tag"><input type="checkbox" value="'+esc(x)+'"> '+esc(x)+'</label>').join("")+'</div></div>'
    :'<div class="field"><label for="email">Email address</label><input id="email" name="email" type="email" required autocomplete="email" placeholder="you@example.com"></div>'+
      (isForgot?"":'<div class="field"><label for="password">Password</label><input id="password" name="password" type="password" required minlength="8" autocomplete="'+(isRegister?"new-password":"current-password")+'" placeholder="At least 8 characters"></div>')+
      (isRegister?'<div class="field"><label for="fullName">Your name</label><input id="fullName" name="fullName" required maxlength="80" autocomplete="name" placeholder="Name"></div><div class="field"><label for="confirmPassword">Confirm password</label><input id="confirmPassword" name="confirmPassword" type="password" required minlength="8" autocomplete="new-password" placeholder="Repeat your password"></div>':"");

  const links=isRegister
    ?'<a href="/login/">Already registered? Sign in</a>'
    :isForgot
      ?'<a href="/login/">Back to sign in</a>'
      :'<a href="/forgot-password/">Forgot password?</a> · <a href="/register/">Create an account</a>';

  const googleButton=(!isForgot&&!isWelcome)
    ?'<button class="button button-secondary google-auth-button" type="button" data-google-signin><span class="google-g" aria-hidden="true">G</span> Continue with Google</button><div class="auth-divider"><span>OR CONTINUE WITH EMAIL</span></div>'
    :"";

  const form='<form class="auth-form" data-auth-form data-auth-mode="'+mode+'">'+fields+
    (isRegister?'<label class="field consent-field"><span><input type="checkbox" required> I agree to the <a href="/terms/">Terms</a> and <a href="/privacy/">Privacy Policy</a>.</span></label>':"")+
    '<button class="button button-primary" type="submit">'+(isRegister?"Create account":isForgot?"Send password reset link":isWelcome?"Save interests":"Sign in")+' ↗</button>'+
    '<div class="inline-message" data-auth-message role="status" aria-live="polite"></div></form>';

  const methodNote=mode==="login"
    ?'<p class="auth-method-note">Use the same sign-in method linked to your account. Google and email/password are separate methods until they are linked.</p>'
    :"";
  const story=isForgot
    ?'<div class="auth-story-art"><span class="auth-story-spark">✳</span><span class="auth-story-orbit orbit-one"></span><span class="auth-story-orbit orbit-two"></span><strong>Back to your space.</strong></div><h2>Access should feel simple.</h2><p>Reset your password securely, then return to the discoveries and products connected to your account.</p>'
    :'<div class="auth-story-art"><span class="auth-story-spark">✳</span><span class="auth-story-orbit orbit-one"></span><span class="auth-story-orbit orbit-two"></span><div class="auth-preview-card"><small>NEXAUREN / DISCOVER</small><strong>Make room for better finds.</strong><div><i></i><i></i><i></i></div></div></div><h2>A useful space for what you find and build.</h2><p>Keep your discoveries close, manage the products you own and understand the activity that Discover actually measures.</p><div class="auth-story-points"><span><b>01</b> Save useful finds</span><span><b>02</b> Manage your listings</span><span><b>03</b> Review measured activity</span></div>';
  return '<main class="container auth-page"><aside class="auth-story"><a class="auth-story-brand" href="/">'+brand()+'</a>'+story+'<div class="auth-story-footer"><span>USEFUL OVER NOISY</span><span>© 2026 NEXAUREN</span></div></aside>'+
    '<section class="auth-wrap"><div class="eyebrow">NEXAUREN DISCOVER</div><h1>'+esc(title)+'</h1><p>'+esc(intro)+'</p>'+
    '<div class="auth-note" data-auth-status role="status">Preparing secure sign-in…</div>'+
    googleButton+methodNote+form+
    '<p class="auth-links">'+links+'</p>'+
    '<p class="auth-security">Your sign-in details are handled by our secure identity provider. Nexauren Discover never sees your password.</p>'+
    '</section></main>';
}
