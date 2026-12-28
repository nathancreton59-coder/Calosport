# Fabrique les voix : HF_HOME=… python prises.py <dossier hors du dépôt> casting | repliques   (≈ 10 s de calcul par seconde de voix, un seul calcul à la fois : 7 Go de mémoire)
# pip install voxcpm "torch==2.8.0" "torchaudio==2.8.0" ; modèle openbmb/VoxCPM2, licence Apache 2.0 (usage commercial permis). Voix INVENTÉES d'après la description : ne jamais y mettre l'enregistrement d'une vraie personne.
# 1. casting : plusieurs voix par personnage ; garder la meilleure dans CHOIX. 2. repliques : la voix choisie joue chaque phrase avec son intention. Puis noter les prises retenues dans prises.json et lancer voix.py.
import sys,os,time,torch,soundfile as sf
O,QUOI=sys.argv[1],sys.argv[2]; os.makedirs(O,exist_ok=True); torch.set_num_threads(os.cpu_count())
CASTING=[["al", 4, "A young French man in his mid twenties, warm, lively and natural everyday voice, like chatting with a friend, native Parisian French", "Bon, cette année c'est décidé, je m'y mets ! Enfin... dès que la pluie s'arrête, hein."],
 ["le", 4, "A young French woman in her mid twenties, bright, energetic, smiling and natural voice, like cheering up her best friend, native French", "Allez, lève-toi, on y va ensemble ! Franchement, tu vas voir, après tu te sentiras trop bien."],
 ["ch", 3, "A middle-aged French man, very deep, low, lazy and sarcastic voice, bored, speaking slowly, dry humour, native French", "Mouais. Bien sûr. Et moi, demain, je me mets au yoga."],
 ["ma", 3, "A cheerful elderly French woman, seventy-five years old, slightly shaky but dynamic and mischievous voice, native French", "Allez, mon petit, on se dépêche ! C'est trop facile. Attendez-moi, j'arrive !"],
 ["ba", 3, "A tiny cute French cartoon child character, very high-pitched, excited and happy voice, native French", "Oui ! Ouais, on y va ! Super, on sort enfin de la boîte !"]]
CHOIX={"al":1,"le":1,"ch":2,"ma":0,"ba":0}
REPLIQUES=[["al_mets", 4, "proud and determined, joyful, a little tipsy at a New Year's party", "Cette année, je m'y mets !"],
 ["al_allez", 4, "jogging, slightly out of breath, cocky and happy", "Allez, allez ! Trop facile !"],
 ["al_parti", 4, "energetic, excited, motivated", "C'est parti !"],
 ["al_euhnon", 4, "hesitating, then flatly refusing, disgusted by the rain", "Euh... non."],
 ["al_demain", 4, "very lazy, sleepy, mumbling with his mouth full", "J'irai demain."],
 ["al_hein", 5, "surprised, puzzled", "Hein ?"],
 ["al_bon", 4, "sighing, giving in with a smile", "Bon... d'accord."],
 ["al_huit", 5, "straining, lifting a heavy weight, out of breath", "Huit !"],
 ["al_neuf", 5, "straining hard, lifting a heavy weight", "Neuf !"],
 ["al_dix", 5, "shouting in triumph after a big effort", "Dix !"],
 ["al_parti2", 4, "laughing, joyful, energetic", "C'est parti !"],
 ["al_tour", 4, "playful, warm, smiling", "À ton tour, Léa !"],
 ["al_allez1", 4, "shouting encouragement, cheerful", "Allez !"],
 ["le_lea", 5, "shouting encouragement, very enthusiastic, cheering", "Allez ! Courage ! Tu vas y arriver !"],
 ["le_lneuf", 5, "straining hard, lifting a heavy weight", "Neuf !"],
 ["le_ldix", 5, "shouting in triumph after a big effort", "Dix !"],
 ["le_lirai", 4, "very lazy, sleepy, whining a little", "J'irai demain."],
 ["le_lhein", 5, "surprised, puzzled", "Hein ?"],
 ["ch_mouais", 4, "unconvinced, bored, sarcastic", "Mouais."],
 ["ch_biensur", 4, "dry irony, slow", "Bien sûr."],
 ["ch_pasmal", 4, "grudgingly impressed, slow", "Pas mal."],
 ["ma_attendez", 4, "calling out loudly, out of breath, amused", "Attendez-moi !"],
 ["ba_oui", 5, "shouting with joy", "Oui !"],
 # mots courts : joués dans une phrase entière, puis découpés (début et fin dans prises.json), c'est bien plus naturel qu'un mot seul
 ["al_compte", 3, "breathing hard with the effort of lifting a weight, determined, natural voice", "Allez, sept ! Huit ! Neuf ! Et... dix !"],
 ["le_compte", 3, "breathing hard with the effort of lifting a weight, determined, natural voice, medium pitch", "Allez, sept ! Huit ! Neuf ! Et... dix !"],
 ["le_lea2", 4, "encouraging a friend warmly, smiling, lively, natural voice, medium pitch", "Allez ! Courage ! Tu vas y arriver !"],
 ["le_lirai2", 3, "lazy, tired, sighing, low natural voice", "Oh, il pleut... J'irai demain."],
 ["al_mets2", 3, "proud, smiling, determined, natural voice", "Cette année, je m'y mets !"],
 ["al_hein2", 3, "surprised, natural voice", "Hein ? C'est quoi, ça ?"],
 ["le_hein2", 3, "surprised, natural voice, medium pitch", "Hein ? C'est qui, ça ?"],
 ["ch_mouais2", 3, "unconvinced, bored, natural low voice", "Mouais... On verra bien."],
 ["ch_pasmal2", 3, "grudgingly impressed, natural low voice", "Pas mal. Pas mal du tout."],
 ["ma_attendez2", 3, "calling out, amused, out of breath, natural voice", "Oh là là ! Attendez-moi !"],
 ["al_ouais", 3, "laughing with a friend, happy, relieved, natural voice", "Ouais ! On l'a fait !"],
 ["le_ouais", 3, "laughing with a friend, happy, relieved, natural voice, medium pitch", "Ouais ! On l'a fait !"],
 ["le_hein3", 4, "puzzled, soft natural voice, low pitch", "Hein ? Qu'est-ce que c'est ?"],
 ["le_ouais3", 3, "happy, smiling, natural voice, low pitch", "Ouais ! Trop bien !"]]
from voxcpm import VoxCPM
M=VoxCPM.from_pretrained("openbmb/VoxCPM2",load_denoiser=False,optimize=False,device="cpu"); J=CASTING if QUOI=="casting" else REPLIQUES
for i in range(max(j[1] for j in J)):                        # tout une fois, puis une deuxième prise, etc. : on peut arrêter quand on veut
    for n,c,consigne,texte in J:
        f=f"{O}/{n}-{i}.wav"
        if i>=c or os.path.exists(f): continue
        torch.manual_seed(100*i+7); kw={} if QUOI=="casting" else {"reference_wav_path":f"{O}/{n[:2]}-{CHOIX[n[:2]]}.wav"}
        t=time.time(); w=M.generate(text=f"({consigne}){texte}",cfg_value=2.0,inference_timesteps=10,retry_badcase=False,max_len=90 if QUOI=="casting" else 48,**kw); sf.write(f,w,48000); print(n,i,round(len(w)/48000,2),"s, calcul",round(time.time()-t),"s",flush=True)
