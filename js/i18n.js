/* i18n.js - t('English text') -> Gujarati when language is GJ. Add every new visible string to GU. */
const GU = {
  'Daily':'દૈનિક','Study':'અભ્યાસ','Tests':'ટેસ્ટ','Results':'પરિણામ','Status':'સ્થિતિ',
  'Dashboard':'ડેશબોર્ડ','Students':'વિદ્યાર્થીઓ','Study Material':'અભ્યાસ સામગ્રી','Manage Tests':'ટેસ્ટ મેનેજ','Reports':'રિપોર્ટ','Retakes':'ફરી ટેસ્ટ','Learning':'લર્નિંગ',
  'Smart Study Learning Module':'સ્માર્ટ સ્ટડી લર્નિંગ મોડ્યુલ','Attendance':'હાજરી','Logout':'લોગઆઉટ','Teacher':'શિક્ષક','Student':'વિદ્યાર્થી',
  'Enter Your Details':'તમારી વિગત લખો','Full Name':'પૂરું નામ','Gender':'જાતિ','Male':'પુરુષ','Female':'સ્ત્રી','Save & Continue':'સાચવો અને આગળ વધો','Edit Profile':'પ્રોફાઇલ સુધારો',
  'Not Set':'નક્કી નથી','Batch':'બેચ','Teacher Control Panel':'શિક્ષક કંટ્રોલ પેનલ','Chapters':'પ્રકરણ',"Today's tasks":'આજના કાર્યો','complete':'પૂર્ણ','day streak':'દિવસ સતત','Weak Topics':'નબળા વિષયો','Tap a topic to open':'વિષય પર ટેપ કરો','Batches':'બેચ','Attempts':'પ્રયાસો','Avg %':'સરેરાશ %','Pass Rate':'પાસ દર','Talent Leaderboard':'ટેલેન્ટ લીડરબોર્ડ','Coming soon':'જલ્દી આવશે','Home':'હોમ','Profile':'પ્રોફાઇલ','Learn':'શીખો','Login':'લોગિન','Settings':'સેટિંગ્સ','Analytics':'એનાલિટિક્સ','Notices':'સૂચનાઓ','Timetable':'સમયપત્રક','Start Test':'ટેસ્ટ શરૂ કરો','Submit':'સબમિટ','Attempted':'આપેલ','Closed':'બંધ','My Results':'મારા પરિણામ','Tests taken':'આપેલ ટેસ્ટ','Average':'સરેરાશ','Best':'શ્રેષ્ઠ','Continue':'આગળ વધો','Open':'ખોલો','Save':'સાચવો','Cancel':'રદ કરો','Delete':'કાઢી નાખો','Edit':'સુધારો','Search':'શોધો'
};
const I18n = {
  lang:'en',
  init(){ this.lang = LS.get('lang', 'en'); this.apply(); },
  set(l){ this.lang = l; LS.set('lang', l); document.documentElement.lang = l === 'gu' ? 'gu' : 'en'; this.apply(); App.render(); },
  apply(){
    $$('#lang button').forEach(b => b.classList.toggle('on', b.dataset.l === this.lang));
    $$('[data-t]').forEach(el => { el.dataset.o = el.dataset.o || el.textContent; el.textContent = t(el.dataset.o); });
  }
};
const t = s => (I18n.lang === 'gu' && GU[s]) || s;
