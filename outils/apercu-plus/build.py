# Aperçu privé de Calosport+ (avant la mise en ligne) : la vraie appli avec une fausse base, rangée en 45 fichiers environ.
# python3 outils/apercu-plus/build.py /dossier/vide/hors/du/depot, puis publier ce dossier en artefact privé. À supprimer après le lancement.
import re,json,os,shutil,glob,sys
S=os.path.dirname(os.path.abspath(__file__))+'/'; R=os.path.abspath(S+'../..')+'/'; O=os.path.abspath(sys.argv[1])+'/'   # dossier d'arrivée, hors du dépôt
assert not os.path.exists(O) or not os.listdir(O), "donner un dossier vide : ce script n'efface rien"
os.makedirs(O+'app/vendor/fonts'); os.makedirs(O+'mails')
PAGES='index calories recettes sport progress objectifs calendar library social monthly-report settings plus legal aide'.split()
ref=json.load(open(R+'tests/simulation/ref.json'))
seed=open(S+'seed-web.js').read().replace('__FOODS__',json.dumps(ref['food'],ensure_ascii=False,separators=(',',':'))).replace('__EX__',json.dumps(ref['ex'],ensure_ascii=False,separators=(',',':')))
open(O+'app/apercu-donnees.js','w').write(seed)
schema=json.load(open(R+'tests/simulation/schema.json')); schema['profiles']+=['steps_enabled','steps_goal','mood_enabled','mood_consent_at']; schema['workouts']+=[c for c in ('friends_hidden',) if c not in schema['workouts']]; schema['mood_logs']=['id','user_id','mood_date','mood','updated_at']
mock=open(R+'tests/simulation/mock-supabase.js').read().replace('__SCHEMA__',json.dumps(schema))
mock,k=re.subn(r'    my_plus: \(\) => load.*\n','',mock); assert k==1
a='    get_friends_list: () =>'; assert mock.count(a)==1
mock=mock.replace(a,'''    my_plus: () => window.__apercuPlus(),
    pick_recipe: (a) => window.__apercuPick(a.p_recipe, a.p_drop),
    start_plus_trial: () => window.__apercuSet(window.__APERCU.trial),
'''+a)
a='  window.supabase = {'; assert mock.count(a)==1
mock=mock.replace(a,'  window.__simPut = (k, v) => { const db = load(); db[k] = v; save(db); };\n'+a)
open(O+'app/vendor/supabase.js','w').write(mock+open(S+'mock-extra.js').read())
used=set()
for p in PAGES:
    h=open(R+p+'.html').read()
    h=re.sub(r'<!-- Seules les adresses.*?-->\n','',h)
    h,n=re.subn(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n','',h); assert n==1,p
    h,n=re.subn(r'<style id="af">.*?</noscript>\n','<script src="apercu-donnees.js"></script>\n',h); assert n==1,p
    h=re.sub(r'<link rel="canonical"[^>]*>|<link rel="manifest"[^>]*>|<meta property="og:[^>]*>|<script type="application/ld\+json">.*?</script>','',h,flags=re.S)
    h=h.replace('<meta charset="UTF-8">','<meta charset="UTF-8">\n<meta name="robots" content="noindex">',1)
    for m in re.findall(r'(?:src|href)=\\?["\']([\w./-]+\.(?:js|css|svg|png|jpg|webmanifest))(?:\?v=\w+)?\\?["\']',h): used.add(m)
    open(O+'app/'+p+'.html','w').write(h)
used-={'vendor/supabase.js','apercu-donnees.js','sw.js'}
for f in list(used)+['calosport-icon-192.png','calosport-icon.svg','calosport-logo-dark.png','calosport-logo-light.png']+['vendor/fonts/'+os.path.basename(x) for x in glob.glob(R+'vendor/fonts/*')]:
    if os.path.exists(R+f): shutil.copy(R+f,O+'app/'+f)
    else: print('absent',f)
# pas de service worker dans l'aperçu ; la page de paiement est remplacée par une page d'explication
p=O+'app/pwa.js'; s=open(p).read(); s=s.replace('if ("serviceWorker" in navigator) {','if (false) {',1); open(p,'w').write(s)
p=O+'app/plus-page.js'; s=open(p).read(); a='location.href = url;'; print('liens stripe',s.count(a)); s=s.replace(a,'location.href = url.replace(/^https:\\/\\/checkout\\.stripe\\.com\\/apercu/, "paiement.html").replace(/^https:\\/\\/billing\\.stripe\\.com\\/apercu/, "paiement.html?factures=1");'); open(p,'w').write(s)
for d in ('login','bienvenue','onboarding','consent','mot-de-passe'): shutil.copy(S+'absent.html',O+'app/'+d+'.html')
shutil.copy(S+'paiement.html',O+'app/paiement.html'); shutil.copy(S+'index.html',O+'index.html')
for f in glob.glob(R+'docs/emails/plus-*.html'): open(O+'mails/'+os.path.basename(f),'w').write(open(f).read().replace('https://calosport.fr/calosport-icon-192.png','../app/calosport-icon-192.png'))
n=sum(len(f) for _,_,f in os.walk(O)); print(n,'fichiers',sum(os.path.getsize(os.path.join(d,x)) for d,_,f in os.walk(O) for x in f)//1024,'Ko')
p=O+'app/config.js'; s=open(p).read(); s,k=re.subn(r'sb_publishable_\w+','apercu',s); assert k==1; open(p,'w').write(s)
# ---------- moins de fichiers : styles et scripts rangés dans chaque page ----------
A=O+'app/'; KEEP={'tech-info.js','apercu-donnees.js','i18n-en.js','names-en.js'}
fc=open(A+'vendor/fonts.css').read(); fc=re.sub(r'(/\*[^*]*\*/\s*)?@font-face\s*\{[^}]*latin-ext[^}]*\}','',fc)
allcss=''
for f in glob.glob(A+'*.html'):
    n=os.path.basename(f); h=open(f).read()
    if n in ('login.html','bienvenue.html','onboarding.html','consent.html','mot-de-passe.html','paiement.html'):
        continue
    def css(m):
        p=m.group(1); s=fc if p=='vendor/fonts.css' else open(A+p).read()
        if p.startswith('vendor/'): s=s.replace('url("fonts/','url("vendor/fonts/').replace("url('fonts/","url('vendor/fonts/").replace('url(fonts/','url(vendor/fonts/')
        return '<style>'+s+'</style>'
    h=re.sub(r'<link rel="stylesheet" href="([\w./-]+\.css)(?:\?v=\w+)?">',css,h)
    def js(m):
        p=m.group(1)
        if p in KEEP or not os.path.exists(A+p): return m.group(0)
        s=open(A+p).read()
        if 'currentScript' in s: KEEP.add(p); return m.group(0)
        return '<script>'+re.sub(r'</script','<\\/script',s,flags=re.I).replace('<!--','<\\!--')+'\n</script>'
    h=re.sub(r'<script src="([\w./-]+\.js)(?:\?v=\w+)?"></script>',js,h)
    print(n,re.findall(r'<(?:script|link)[^>]*(?:src|href)=[^>]*\.(?:js|css)[^>]*>',h)[:6])
    open(f,'w').write(h)
open(A+'vendor/fonts.css','w').write(fc)
left=''.join(open(f).read() for f in glob.glob(A+'*.html')+glob.glob(O+'*.html')+glob.glob(O+'mails/*.html'))
for d,_,fs in os.walk(O):
    for x in fs:
        q=os.path.join(d,x)
        if x.endswith('.html') or x in KEEP or x=='fonts.css': continue
        if 'latin-ext' in x or x.endswith(('.js','.css')) and not re.search(r'["\']'+re.escape(os.path.relpath(q,A))+r'(\?v=\w+)?["\']',left) or x.endswith(('.svg','.png','.jpg')) and x not in left: os.remove(q)
L=[os.path.relpath(os.path.join(d,x),O) for d,_,fs in os.walk(O) for x in fs]; print(len(L),'fichiers',sum(os.path.getsize(O+x) for x in L)//1024,'Ko'); print(' '.join(sorted(L)))
