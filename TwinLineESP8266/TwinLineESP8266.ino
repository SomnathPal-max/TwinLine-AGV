// TwinLine hardware-only build, ESP8266 NodeMCU. See START_HERE.md.
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <WebSocketsServer.h>
#include "Bridge.h"
#include "Dashboard.h"
// Set a private password locally. Wi-Fi stays off until configured.
const char AP_PASSWORD[] = "";
ESP8266WebServer http(80);
WebSocketsServer sockets(81);
Bridge bridge;
int controller=-1;
char ticket[33]={};
uint32_t issued=0;
void stopSession(){
  if(controller>=0)Serial.println("TL1 STOP");
  controller=-1;bridge.reset();ticket[0]=0;
}
bool localPage(){
  if(http.hostHeader()!="192.168.4.1" && http.hostHeader()!="192.168.4.1:80"){
    http.send(403,"text/plain","Denied");return false;
  }
  http.sendHeader("Cache-Control","no-store");
  http.sendHeader("X-Frame-Options","DENY");return true;
}
void dashboard(){
  if(!localPage())return;
  http.sendHeader("Content-Encoding","gzip");
  http.send_P(200,PSTR("text/html; charset=utf-8"),(PGM_P)DASHBOARD,sizeof(DASHBOARD));
}
void issueTicket(){
  if(!localPage())return;
  if(controller>=0){http.send(409,"text/plain","Busy");return;}
  for(int i=0;i<8;i++)snprintf(ticket+4*i,5,"%04lx",(unsigned long)random(65536L));
  issued=millis();http.send(200,"text/plain",ticket);
}
void onSocket(uint8_t client,WStype_t kind,uint8_t *data,size_t size){
  if(kind==WStype_DISCONNECTED && controller==client){stopSession();return;}
  if(kind!=WStype_TEXT||size>46||!size||memchr(data,0,size))return;
  char message[48];memcpy(message,data,size);message[size]=0;
  uint32_t now=millis();
  if(controller<0 && ticket[0] && now-issued<8000 && !strcmp(message,ticket) && bridge.open(ticket,now)){
    controller=client;ticket[0]=0;sockets.sendTXT(client,"READY");return;
  }
  if(client!=controller||controller<0)return;
  // Before the first Nano report the browser can wait, but cannot send motion.
  if(!strcmp(message,"WAIT")&&!bridge.have){bridge.poll(bridge.owner,now);return;}
  if(!bridge.allowWire(message,now)||!bridge.poll(bridge.owner,now))return;
  Serial.println(message);
}
void setup(){
  WiFi.persistent(false);WiFi.mode(WIFI_OFF);Serial.begin(115200);
  if(strlen(AP_PASSWORD)<12||strlen(AP_PASSWORD)>63){
    Serial.println("Set AP_PASSWORD before use.");return;
  }
  Serial.flush();Serial.swap(); // RX GPIO13 / D7, TX GPIO15 / D8
  WiFi.mode(WIFI_AP);
  if(!WiFi.softAP("TwinLine-AGV-AP",AP_PASSWORD,1,false,1)){WiFi.mode(WIFI_OFF);return;}
  http.on("/",HTTP_GET,dashboard);http.on("/session",HTTP_GET,issueTicket);http.begin();
  sockets.begin();sockets.onEvent(onSocket);
}
void loop(){
  if(WiFi.getMode()!=WIFI_AP){delay(25);return;}
  if(bridge.expired(millis())||WiFi.softAPgetStationNum()==0)stopSession();
  http.handleClient();sockets.loop();
  while(Serial.available()){
    const char ch=(char)Serial.read();
    if(controller<0)continue;
    bridge.ingest(ch,millis());
    if(ch=='\n'){
      const char *packet=bridge.take(millis());
      if(*packet)sockets.sendTXT(controller,packet);
    }
  }
  yield();
}
