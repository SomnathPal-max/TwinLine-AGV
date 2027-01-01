#pragma once
#include <stdint.h>
#include <string.h>
#include <stdio.h>
// The bridge never originates motion or heartbeats. Only one current browser can write.
struct Bridge {
  char owner[33]={}, latest[150]={}, line[150]={};
  size_t used=0;
  bool discard=false, fresh=false, have=false, ack=false;
  uint32_t lastPoll=0, lastFrame=0;

  bool expired(uint32_t now)const{return owner[0] && uint32_t(now-lastPoll)>=480;}
  void reset(){owner[0]=0;fresh=have=ack=discard=false;used=0;}
  bool open(const char *key,uint32_t now){
    if(strlen(key)!=32||strspn(key,"0123456789abcdef")!=32)return false;
    if(owner[0]&&!expired(now))return false;
    reset();strcpy(owner,key);lastPoll=now;return true;
  }
  bool poll(const char *key,uint32_t now){
    if(!owner[0]||expired(now)||strcmp(owner,key))return false;
    lastPoll=now;return true;
  }
  bool allow(const char *cmd,uint32_t now)const{
    if(!owner[0]||expired(now))return false;
    if(!strcmp(cmd,"TL1 STOP")||!strcmp(cmd,"TL1 PAUSE"))return true;
    if(!have||uint32_t(now-lastFrame)>300)return false;
    const char *valid[]={"H","RESUME","GO 1","GO 2","GO 3","HANDOVER","RESET","CLEAR","CAL","HOME 1","HOME 2","HOME 3"};
    if(strncmp(cmd,"TL1 ",4))return false;
    for(auto v:valid)if(!strcmp(cmd+4,v))return true;
    int p,i,d;char extra;
    return strlen(cmd)<=16 && !strncmp(cmd,"TL1 PID ",8) &&
      strspn(cmd+8,"0123456789 ")==strlen(cmd+8) &&
      sscanf(cmd+8,"%2d %1d %2d%c",&p,&i,&d,&extra)==3 &&
      p>=5 && p<=25 && i>=0 && i<=3 && d>=0 && d<=15;
  }
  bool allowWire(const char *wire,uint32_t now)const{
    if(!strcmp(wire,"TL1 H"))return allow(wire,now);
    if(strncmp(wire,"TL1 #",5))return false;
    size_t digits=strspn(wire+5,"0123456789");
    if(!digits||digits>5||wire[5+digits]!=' '||strlen(wire+6+digits)>16)return false;
    char normal[24];snprintf(normal,sizeof(normal),"TL1 %s",wire+6+digits);
    return allow(normal,now);
  }
  void ingest(char ch,uint32_t now){
    if(ch=='\r')return;
    if(ch!='\n'){
      if(ch<32||ch>126||used>=sizeof(line)-2)discard=true;
      else if(!discard)line[used++]=ch;
      return;
    }
    line[used]=0;
    if(!discard && used>4 && !strncmp(line,"TL1,",4)){
      unsigned commas=0;
      for(size_t i=3;i<used;i++)if(line[i]==',')commas++;
      if(commas==3 && !strncmp(line,"TL1,ACK,",8) && strspn(line+8,"0123456789,")==used-8){
        line[used++]='\n';line[used]=0;strcpy(latest,line);ack=fresh=true;
      }else if(commas==22 && strspn(line+4,"0123456789,-")==used-4){
        line[used++]='\n';line[used]=0;
        strcpy(latest,line);fresh=have=true;ack=false;lastFrame=now;
      }
    }
    used=0;discard=false;
  }
  const char *take(uint32_t now){
    if(!fresh||(!ack&&uint32_t(now-lastFrame)>300))return "";
    fresh=false;return latest;
  }
};
