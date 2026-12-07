import { Group } from './vendor/three.js';
import { animateFigure, SHIN, THIGH } from './figure-motion.js';

export const FIGURES = [
  {name:'Storm Runner', color:'Violet', hex:'#9a6add', skin:'#c58a66', hair:'#29253d', uniform:'#3c3156', trim:'#dec3fb'},
  {name:'Tide Captain', color:'Coral', hex:'#e88048', skin:'#d49c72', hair:'#47312a', uniform:'#34424c', trim:'#ffcb8d'},
  {name:'Jade Duelist', color:'Mint', hex:'#36b98c', skin:'#9b654c', hair:'#1d3130', uniform:'#234a47', trim:'#b7edd1'},
  {name:'Sun Sentinel', color:'Gold', hex:'#e9b747', skin:'#b87b53', hair:'#633f29', uniform:'#4b3532', trim:'#fbe0a6'},
  {name:'Frost Scout', color:'Blue', hex:'#56a2e8', skin:'#d3a580', hair:'#2e465d', uniform:'#223a50', trim:'#c2ebff'},
  {name:'Rose Brawler', color:'Pink', hex:'#db6eab', skin:'#a36a55', hair:'#742f58', uniform:'#472d46', trim:'#ffd2e8'},
];

export function buildFigure(index, {solid,bar}) {
  const design = FIGURES[index];
  const {hex,skin,hair,uniform,trim} = design;
  const group = new Group();
  const body = new Group();
  group.add(body);
  const form = (shape,color,position,scale) => solid(body,shape,color,position,scale);
  const bone = (color,from,to,size,shape) => bar(body,color,from,to,size,shape);
  const boots = '#22302f';
  const arms=[];
  const legs=[];
  Object.assign(group.userData,{arms,legs,body});

  for (const side of [-1,1]) {
    const hip = new Group();
    const knee = new Group();
    const boot = new Group();
    hip.position.x = side*.095;
    knee.position.y = -THIGH;
    boot.position.y = -SHIN;
    group.add(hip);
    hip.add(knee);
    knee.add(boot);
    legs.push({hip,knee,boot});
    bar(hip,uniform,[0,0,0],[0,-THIGH,0],.067);
    bar(knee,hex,[0,0,0],[0,-SHIN,0],.054);
    solid(boot,'sphere',boots,[0,0,.032],[.073,.046,.087]);
    solid(boot,'sphere',uniform,[0,.009,.081],[.062,.029,.045]);
    const shoulder = [side*.142,.583,.006];
    const elbow = [side*.193,.477,side===1 ? .113 : -.006];
    const fist = [side*.169,side===1 ? .444 : .394,side===1 ? .188 : .052];
    const arm=new Group();
    arm.position.set(...shoulder);
    body.add(arm);arms.push(arm);
    const relative=point=>point.map((value,axis)=>value-shoulder[axis]);
    solid(arm,'sphere',hex,[0,0,0],[.081,.071,.083]);
    bar(arm,hex,[0,0,0],relative(elbow),.054);
    bar(arm,uniform,relative(elbow),relative(fist),.044);
    solid(arm,'sphere',index===5?trim:skin,relative(fist),index===5?[.081,.079,.076]:[.052,.055,.052]);
  }
  form('sphere',hex,[0,.503,0],[.153,.136,.119]).rotation.z = -.10;
  form('disc',uniform,[0,.406,.001],[.143,.054,.118]);
  form('sphere',trim,[.018,.421,.119],[.045,.027,.017]);
  form('sphere',uniform,[0,.535,-.085],[.123,.111,.067]);
  bone(trim,[-.09,.58,.097],[.079,.439,.111],.025,'box');

  form('sphere',hair,[0,.704,-.043],[.157,.161,.131]);
  form('sphere',skin,[0,.697,.044],[.136,.136,.106]);
  form('sphere',skin,[0,.669,.139],[.033,.034,.034]);
  for (const side of [-1,1]) {
    form('sphere',skin,[side*.124,.683,.030],[.029,.045,.031]);
    form('sphere','#fff0d5',[side*.053,.717,.134],[.037,.029,.019]);
    form('sphere','#22252f',[side*.051,.716,.149],[.015,.021,.009]);
    form('box',hair,[side*.052,.751,.129],[.064,.016,.020]).rotation.z = side*.25;
  }
  form('box','#79443b',[0,.646,.140],[.045,.010,.018]).rotation.z = -.10;
  form('sphere',hair,[0,.802,.006],[.145,.079,.134]);

  const features = [
    () => {
      for (const [i,x] of [-.128,-.065,.015,.093,.138].entries()) {
        bone(hair,[x,.783,-.011],[x*.98-.054,.904-i*.008,-.027+i*.016],.076,'spike');
      }
      form('disc',trim,[0,.610,.008],[.139,.064,.118]);
      const scarf = bone(hex,[-.08,.610,-.09],[-.239,.68,-.217],.066,'box');
      scarf.rotation.z += .21;
    },
    () => {
      form('sphere','#374354',[0,.820,-.005],[.152,.091,.126]).rotation.z = -.27;
      form('disc','#506072',[0,.802,.010],[.163,.038,.142]).rotation.z = -.27;
      form('box','#efd691',[.019,.808,.136],[.053,.047,.022]).rotation.z = -.27;
      for (const side of [-1,1]) {
        bone(trim,[side*.096,.574,.075],[side*.068,.454,.109],.026,'box');
        form('sphere','#e2aa59',[side*.127,.675,.060],[.025,.036,.025]);
      }
    },
    () => {
      form('disc',trim,[0,.777,.020],[.149,.040,.125]);
      form('sphere',hair,[0,.852,-.075],[.079,.076,.066]);
      bone('#22433d',[-.188,.291,-.094],[.139,.713,-.135],.038,'box');
      bone('#efd193',[.080,.650,-.141],[.173,.789,-.147],.028);
      form('disc','#f1ce85',[.110,.691,-.143],[.058,.023,.058]).rotation.z = -.54;
    },
    () => {
      for (const side of [-1,1]) {
        form('rock',trim,[side*.151,.583,.005],[.105,.079,.104]);
        bone('#b46b33',[side*.107,.780,.034],[side*.123,.866,.048],.061,'spike');
      }
      bone('#93653b',[.214,.147,.169],[.214,.742,.169],.028);
      form('rock','#f8ce70',[.214,.790,.169],[.064,.087,.065]);
      form('box','#df9d59',[0,.781,.124],[.111,.033,.040]);
    },
    () => {
      form('sphere',uniform,[0,.761,-.027],[.174,.143,.119]);
      form('sphere',hex,[0,.832,.019],[.158,.067,.113]);
      form('disc',trim,[0,.619,.030],[.145,.063,.121]);
      form('box','#b7e4fa',[0,.695,.151],[.230,.038,.018]).rotation.z = -.07;
      form('box','#3c779e',[0,.695,.164],[.161,.022,.014]).rotation.z = -.07;
    },
    () => {
      form('sphere',hair,[-.129,.825,-.048],[.085,.097,.077]);
      form('sphere',hair,[.128,.826,-.047],[.085,.097,.077]);
      form('disc',hex,[0,.789,.012],[.148,.034,.138]);
      form('box',trim,[.093,.800,.126],[.041,.049,.029]).rotation.z = .21;
      form('sphere',trim,[0,.529,.108],[.052,.051,.030]);
    },
  ];
  features[index]();
  const head=new Group();
  head.position.y=.582;
  for(const part of [...body.children]) {
    part.position.y-=.079;
    if(part.position.y<.566) continue;
    head.add(part);
    part.position.y-=head.position.y;
  }
  body.add(head);
  group.userData.head=head;
  animateFigure(group,index,'idle',0,0,0,true);
  return group;
}
