import json,sys,time,torch,soundfile as sf
torch.set_num_threads(2)
from qwen_tts import Qwen3TTSModel
m=Qwen3TTSModel.from_pretrained("../dl/qvd",device_map="cpu",dtype=torch.float32 if len(sys.argv)<4 else torch.bfloat16)
V=["Homme français d'une trentaine d'années, accent parisien natif. Voix grave, chaude, posée et naturelle, comme un ami qui raconte une histoire. Ton de conversation, sincère, léger sourire dans la voix, intonation vivante, petites respirations, jamais publicitaire.",
"Un jeune homme français de vingt-huit ans, natif, parle face caméra de façon spontanée et complice. Voix médium légèrement voilée, rythme dynamique, intonations très naturelles, humaine et enjouée."]
L=[(s or t).replace("*","").replace("\n"," ") for t,s in json.load(open("script.json"))]
L[14]="Calosport. Gratuit, et sans publicité."
i=int(sys.argv[1]);seed=int(sys.argv[2]);torch.manual_seed(seed);t=time.time()
w,sr=m.generate_voice_design(text="\n".join(L),language="French",instruct=V[i],max_new_tokens=900)
sf.write(f"take{i}_{seed}.wav",w[0],sr);print(i,seed,len(w[0])/sr,round(time.time()-t),"s")
