#include "../TwinLineNano/TwinLineNano.ino"
void send(const char *s){char b[36];strcpy(b,s);command(b);}
void spin(int steps,bool beat=true){for(int i=0;i<steps;i++){nowMs+=10;if(beat&&i%10==0)send("TL1 H");loop();}}
int main(){
 setup();spin(10);assert(!armed && !pins[8] && mode==IDLE);
 send("TL1 GO 2");assert(mode==IDLE);
 send("TL1 CAL");
 for(int &v:vals)v=100;spin(50);
 for(int &v:vals)v=910;spin(660);assert(calibrated);
 send("TL1 HOME 1");send("TL1 GO 2");assert(!pins[8]&&mode==IDLE);
 enabled=0;spin(2);send("TL1 GO 2");spin(10);assert(mode==RUN&&pins[8]);
 for(int &v:vals)v=100;vals[3]=vals[4]=910;spin(50);
 spin(60,false);assert(mode==FAULT&&reason==1&&!pins[8]);
 send("TL1 H");spin(5);assert(mode==FAULT);
 send("TL1 CLEAR");assert(mode==PAUSE);send("TL1 RESUME");spin(10);assert(mode==RUN);
 echoUs=500;spin(8);assert(reason==2&&!pins[8]);echoUs=4000;spin(10);
 send("TL1 CLEAR");send("TL1 RESUME");spin(10);send("TL1 STOP");assert(mode==LOCK&&!pins[8]);
 send("TL1 RESET");assert(mode==LOCK);enabled=1;spin(6);send("TL1 RESET");assert(mode==PAUSE);
 enabled=0;spin(4);send("TL1 RESUME");spin(10);
 for(int &v:vals)v=910;spin(5);assert(mode==AT&&station==2&&!pins[8]);
 send("TL1 HANDOVER");assert(mode==IDLE);
 send("TL1 GO 3");spin(1);for(int &v:vals)v=101;spin(4);assert(mode==FAULT&&reason==3&&!pins[8]);
 // Repeat the narrated route with mocked Nano inputs and the real controller code.
 vals[3]=vals[4]=910;spin(5);send("TL1 CLEAR");send("TL1 RESUME");spin(65);
 for(int &v:vals)v=910;
 spin(4);assert(mode==AT);send("TL1 HANDOVER");enabled=1;spin(4);
 send("TL1 HOME 1");enabled=0;spin(2);send("TL1 GO 3");spin(5);
 assert(mode==RUN && station==1 && target==3 && pins[8]);
 for(int &v:vals)v=100;
 vals[3]=vals[4]=910;spin(65);
 echoUs=18*58;spin(10);assert(mode==FAULT&&reason==2&&!pins[8]&&cm==18);
 echoUs=85*58;spin(15);assert(mode==FAULT&&!pins[8]);
 send("TL1 RESUME");assert(mode==FAULT&&!pins[8]);
 send("TL1 CLEAR");spin(3);assert(mode==PAUSE&&!pins[8]);
 send("TL1 RESUME");spin(10);assert(mode==RUN&&pins[8]);
 for(int &v:vals)v=910;
 spin(10);assert(station==2&&mode==RUN&&pins[8]);
 for(int &v:vals)v=100;
 vals[3]=vals[4]=910;spin(65);
 for(int &v:vals)v=910;
 spin(10);assert(station==3&&mode==AT&&!pins[8]);
 send("TL1 HANDOVER");assert(mode==IDLE&&!target);
 send("TL1 GO 1");spin(2);assert(mode==RUN);
 echoUs=0;spin(9);assert(mode==FAULT&&reason==4&&!pins[8]);
 echoUs=85*58;spin(10);send("TL1 CLEAR");send("TL1 RESUME");spin(2);
 assert(pins[8]);enabled=1;spin(1);assert(mode==FAULT&&reason==9&&!pins[8]);
 printf("Controller passed including the complete two-marker delivery, no echo and D12 opened in motion.\n");return 0;
}

