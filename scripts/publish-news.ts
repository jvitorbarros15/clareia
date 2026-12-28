import {publishNews} from '../src/news-publish.ts';

const HELP=`node node_modules/tsx/dist/cli.mjs scripts/publish-news.ts [--root data/private/news] [--dry-run | --clear]
Grava a coleta mais recente na chave news.json do KV NEWS, com as mesmas regras do build, e lê de volta para conferir.
--dry-run mostra tema, veículo e título de cada item e não grava nada. --clear remove a chave, e o site volta ao arquivo estático.
Sai com 0 quando publica, quando não há mudança ou quando não há o que publicar; sai com 1 em qualquer falha.`;

const args=process.argv.slice(2);
if(args.includes('--help')){console.log(HELP);process.exit(0);}
try{
  let root='data/private/news',dryRun=false,clear=false;
  for(let i=0;i<args.length;i++){
    if(args[i]==='--dry-run')dryRun=true;
    else if(args[i]==='--clear')clear=true;
    else if(args[i]==='--root'&&args[i+1]&&!args[i+1].startsWith('--'))root=args[++i];
    else throw new Error('Argumento inválido: '+args[i]);
  }
  console.log(await publishNews({root,dryRun,clear}));
}catch(e){
  console.error(`Notícias não publicadas: ${(e as Error).message}`);
  process.exitCode=1;
}
