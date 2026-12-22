/* Floodlight extra leagues (added after the national teams so older saves keep their indexes).
   Same format as clubs.js: [league, name, short, shirt, trim, estimated, starting XI]
   XI order: GK, LB, CB, CB, RB, CM, DM, CM, LW, ST, RW. Ratings are estimates.
   Squads are based on 2025-26 and may be out of date: edit them in the squad editor.
   "?:70" slots become clearly marked placeholder names. */
window.LEAGUES2=['Eredivisie','Primeira Liga','Saudi Pro League','MLS','Brasileirão'];
window.CLUBS2=[
['Eredivisie','Ajax','AJA','#d2122e','#ffffff',1,'Jaros:76,Wijndal:74,Baas:76,Šutalo:77,Gaaei:75,Taylor:78,Mokio:74,Klaassen:75,Godts:77,Dolberg:76,Berghuis:76'],
['Eredivisie','PSV','PSV','#ed1c24','#ffffff',1,'Kovář:77,Mauro Júnior:75,Obispo:76,Flamingo:77,Dest:77,Veerman:79,Schouten:78,Saibari:79,Perišić:77,Pepi:77,Man:76'],
['Eredivisie','Feyenoord','FEY','#e3051b','#111111',1,'Wellenreuther:76,Bos:75,Watanabe:76,Trauner:76,Read:75,Steijn:77,Hwang In-beom:77,Timber:78,Hadj Moussa:78,Ueda:77,Sauer:74'],
['Eredivisie','AZ Alkmaar','AZ','#c8102e','#ffffff',1,'Owusu-Oduro:74,Møller Wolfe:73,Penetra:75,Goes:74,Maikuma:73,Mijnans:76,Clasie:73,Smit:75,Sadiq:74,Parrott:76,Lahdo:72'],
['Eredivisie','FC Twente','TWE','#e30613','#ffffff',1,'Unnerstall:73,Rots:72,Hilgers:74,Bruns:72,Van Rooij:71,Vlap:73,Eiting:72,Sadílek:73,Ünüvar:74,Lammers:73,?:71'],
['Eredivisie','FC Utrecht','UTR','#e2001a','#ffffff',1,'Barkas:74,El Karouani:75,Van der Hoorn:72,Viergever:72,Horemans:71,Bozdogan:73,Iqbal:73,Jensen:72,Cathline:74,Min:72,Rodríguez:72'],

['Primeira Liga','Benfica','BEN','#e20613','#ffffff',0,'Trubin:81,Dahl:76,António Silva:80,Otamendi:79,Dedić:77,Aursnes:79,Ríos:80,Barrenechea:77,Sudakov:80,Pavlidis:81,Lukebakio:79'],
['Primeira Liga','FC Porto','FCP','#0b4ea2','#ffffff',1,'Diogo Costa:84,Francisco Moura:76,Bednarek:78,Kiwior:79,Alberto Costa:75,Froholdt:77,Varela:79,Gabri Veiga:79,Pepê:78,Samu:80,William Gomes:76'],
['Primeira Liga','Sporting CP','SCP','#008057','#ffffff',1,'Rui Silva:79,Maxi Araújo:78,Diomande:80,Debast:78,Fresneda:75,Morita:78,Hjulmand:81,Pedro Gonçalves:81,Trincão:81,Luis Suárez:80,Catamo:76'],
['Primeira Liga','SC Braga','SCB','#d71920','#ffffff',1,'Horníček:74,Arrey-Mbi:72,Niakaté:74,Paulo Oliveira:73,Víctor Gómez:73,Zalazar:77,Grillitsch:74,Gorby:74,Ricardo Horta:77,Pau Víctor:75,Roger Fernandes:74'],
['Primeira Liga','Vitória SC','VSC','#f2f2f2','#111111',2,'?:72,?:70,?:71,?:70,?:70,?:72,?:71,?:72,?:72,?:71,?:71'],
['Primeira Liga','Famalicão','FAM','#0a2d6e','#ffffff',2,'?:71,?:69,?:70,?:70,?:69,?:71,?:70,?:71,?:71,?:70,?:70'],

['Saudi Pro League','Al-Hilal','HIL','#0a4bb3','#ffffff',0,'Bono:84,Theo Hernández:84,Koulibaly:81,Tambakti:74,Cancelo:83,Rúben Neves:83,Kanno:76,Milinković-Savić:84,Malcom:83,Darwin Núñez:82,Salem Al-Dawsari:78'],
['Saudi Pro League','Al-Nassr','NAS','#f7d417','#1b3a8c',0,'Bento:79,Boushal:72,Simakan:79,Íñigo Martínez:82,Al-Ghannam:74,Brozović:81,Al-Khaibari:73,João Félix:81,Mané:81,Cristiano Ronaldo:85,Coman:82'],
['Saudi Pro League','Al-Ittihad','ITT','#f2c500','#111111',1,'Rajković:78,Al-Shanqeeti:72,Danilo Pereira:78,Kadesh:72,?:71,Kanté:82,Fabinho:80,Aouar:79,Bergwijn:79,Benzema:84,Diaby:80'],
['Saudi Pro League','Al-Ahli','AHL','#0b7a3b','#ffffff',1,'Mendy:82,?:72,Ibañez:80,Demiral:80,?:72,Kessié:81,Millot:79,?:74,Galeno:81,Toney:82,Mahrez:82'],
['Saudi Pro League','Al-Qadsiah','QAD','#d4182b','#f2c500',1,'Casteels:80,?:72,Nacho:80,?:73,?:72,?:74,?:74,?:75,?:75,Quiñones:79,?:74'],
['Saudi Pro League','Al-Ettifaq','ETT','#127a3a','#d4182b',1,'?:73,?:70,?:72,?:71,?:70,Wijnaldum:78,?:72,?:73,?:73,Moussa Dembélé:76,?:73'],

['MLS','Inter Miami','MIA','#f7b5cd','#231f20',1,'Ustari:72,?:72,Falcón:72,?:70,?:70,De Paul:81,?:72,Segovia:74,Allende:78,Messi:87,Suárez:78'],
['MLS','LA Galaxy','LAG','#00245d','#ffd200',1,'Mićović:70,?:70,Yoshida:72,?:70,?:70,Reus:79,?:72,Riqui Puig:78,Paintsil:77,?:73,Gabriel Pec:77'],
['MLS','LAFC','LAF','#111111','#c39e6d',1,'Lloris:79,Hollingshead:71,Long:72,?:71,?:70,Delgado:72,?:72,Tillman:73,Bouanga:80,?:74,Son Heung-min:82'],
['MLS','Seattle Sounders','SEA','#5d9741','#2f5aa8',1,'Frei:74,?:70,Ragen:73,Gómez Andrade:72,Alex Roldan:70,Rusnák:75,Vargas:72,Cristian Roldan:74,De la Vega:75,Morris:73,Rothrock:71'],
['MLS','Columbus Crew','CLB','#fedd00','#111111',1,'Schulte:73,Arfsten:73,Camacho:73,Amundsen:72,Farsi:72,Nagbe:74,Zawadzki:72,Chambost:74,Rossi:76,Abou Ali:76,Russell-Rowe:71'],
['MLS','FC Cincinnati','CIN','#003087','#fe5000',1,'Celentano:73,Orellano:74,Miazga:72,Robinson:74,Yedlin:71,Bucha:74,Nwobodo:74,Evander:79,?:72,Denkey:77,?:72'],
['MLS','New York City FC','NYC','#6cace4','#041e42',1,'Freese:72,O\'Toole:70,Martins:73,Tanasijević:71,Gray:70,Parks:72,?:71,Moralez:72,Fernández Mercau:73,Alonso Martínez:75,Wolf:75'],
['MLS','Atlanta United','ATL','#80000a','#111111',1,'Guzan:70,?:70,Gregersen:71,Williams:71,Lennon:70,Miranchuk:76,Slisz:73,?:72,Lobjanidze:73,Latte Lath:75,Almirón:77'],

['Brasileirão','Flamengo','FLA','#c3281e','#111111',0,'Rossi:79,Alex Sandro:77,Léo Ortiz:78,Léo Pereira:77,Varela:76,Jorginho:80,Pulgar:77,De Arrascaeta:83,Samuel Lino:79,Pedro:80,Carrascal:79'],
['Brasileirão','Palmeiras','PAL','#006437','#ffffff',1,'Weverton:78,Piquerez:77,Gustavo Gómez:79,Murilo:77,Giay:74,Andreas Pereira:79,Aníbal Moreno:77,?:75,Facundo Torres:78,Vitor Roque:79,Flaco López:78'],
['Brasileirão','Botafogo','BOT','#111111','#ffffff',1,'John:76,Alex Telles:76,Barboza:76,?:73,Vitinho:74,Marlon Freitas:77,?:74,Savarino:78,Artur:76,Arthur Cabral:76,Montoro:75'],
['Brasileirão','Fluminense','FLU','#7a1e3a','#0b6e4f',1,'Fábio:73,Renê:72,Thiago Silva:79,Freytes:74,Samuel Xavier:73,Martinelli:75,Hércules:75,Ganso:76,Canobbio:76,Germán Cano:77,Serna:75'],
['Brasileirão','São Paulo','SAO','#ffffff','#d4182b',1,'Rafael:76,Enzo Díaz:74,Arboleda:76,Sabino:74,Cédric Soares:73,Marcos Antônio:75,Pablo Maia:76,Oscar:77,Luciano:76,Calleri:77,Lucas Moura:78'],
['Brasileirão','Corinthians','COR','#ffffff','#111111',1,'Hugo Souza:77,Matheus Bidu:72,Gustavo Henrique:74,André Ramalho:74,Matheuzinho:74,Raniele:74,José Martínez:74,Garro:78,Romero:74,Yuri Alberto:77,Memphis Depay:80'],
['Brasileirão','Atlético Mineiro','CAM','#111111','#ffffff',1,'Everson:76,Arana:77,Lyanco:74,Junior Alonso:75,Natanael:72,Igor Gomes:73,Fausto Vera:75,Scarpa:77,Bernard:75,Hulk:79,Rony:75'],
['Brasileirão','Internacional','SCI','#e30613','#ffffff',1,'Rochet:78,Bernabei:75,Vitão:75,?:72,?:71,Alan Patrick:78,Thiago Maia:74,?:73,Carbonero:75,Borré:77,Enner Valencia:76']
];
