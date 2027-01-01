#include <cassert>
#include <string>
#include "../TwinLineESP8266/Bridge.h"
#include "../TwinLineNano/TwinLineNano.ino"
void deliver(Bridge &b,const std::string &line,uint32_t when){
 for(char c:line)b.ingest(c,when);
}
int main(){
 Bridge b;
 const char key[]="0123456789abcdef0123456789abcdef";
 assert(!b.open("bad",10));assert(b.open(key,10));
 assert(!b.open(key,15));assert(!b.poll("other",16));
 assert(!b.allowWire("TL1 #1 GO 2",17));
 setup();loop();Serial.last.clear();report();
 deliver(b,Serial.last,50);
 assert(!strncmp(b.take(50),"TL1,",4));assert(!*b.take(51));
 assert(b.allowWire("TL1 H",52));assert(!b.allowWire("TL1 #2 GO 2\nTL1 H",52));
 assert(b.allowWire("TL1 #1 GO 2",53));assert(b.allowWire("TL1 #2 PID 15 0 8",53));
 assert(!b.allowWire("TL1 #2 PID 26 0 8",53));
 char heartbeat[]="TL1 H", go[]="TL1 #1 GO 2", home[]="TL1 #2 HOME 1";
 command(heartbeat);Serial.last.clear();command(go);deliver(b,Serial.last,54);
 assert(std::string(b.take(54))=="TL1,ACK,1,0\n"&&mode==IDLE);
 Serial.last.clear();command(home);deliver(b,Serial.last,55);
 assert(std::string(b.take(55))=="TL1,ACK,2,1\n"&&station==1);
 assert(!b.allowWire("TL1 #3 GO 2",355));assert(b.allowWire("TL1 #4 STOP",355));
 assert(b.expired(510));assert(!b.poll(key,510));
 printf("Bridge passed: exclusive session, no replay, stale data, command filter, Nano acceptance and rejection.\n");
}
