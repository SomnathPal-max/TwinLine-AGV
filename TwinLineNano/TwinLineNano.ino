// TwinLine | classic Nano ATmega328P, QTR-8A (analog) and TB6612FNG.
// Supports both USB OTG (Mobile Edition) and UART bridge (ESP8266 WebSocket Edition).
// Read the bench checklist before connecting the motors. Never power them via OTG.
// D12 must first be observed open, then connected to GND to enable motion requests.
// This is an interlock input, NOT a replacement for the physical motor power switch.
#include <Arduino.h>
#include <string.h>
#include <stdlib.h>
const byte PWM_L=5, A1PIN=2, A2PIN=3, PWM_R=6, B1PIN=4, B2PIN=7, STANDBY=8;
const byte TRIGGER=9, ECHO=10, ENABLE=12;
const byte BASE=55, APPROACH_BASE=38, LIMIT=85;
const unsigned long LINK_MS=550, MAX_LEG_MS=30000;
const int CLEAR_CM=25; // Starting value only. Validate with actual load and speed.
const byte sensors[8]={A0,A1,A2,A3,A4,A5,A6,A7};
const byte IDLE=0, RUN=1, PAUSE=2, AT=3, LOCK=4, CAL=5, FAULT=6;
byte mode=IDLE,station=0,target=0,reason=0,prior=IDLE;
bool seenOpen=false,armed=false,calibrated=false,bar=false,approaching=false;
unsigned long lastBeat=0,lastReport=0,lastRead=0,lastPing=0,calStart=0,barTime=0;
unsigned long driveMs=0,driveTick=0;
int cm=0,pwmL=0,pwmR=0,error10=0,prevError=0,integral=0;
byte kp=15,ki=0,kd=8,quality=0,lostSamples=0,reversals=0,lastPatch=0;
unsigned int lastAckSeq=0;
int raw[8],lowVal[8],highVal[8];
byte ir[8];
char buffer[48]; byte used=0;bool overflow=false;
bool linked(){return lastBeat && (unsigned long)(millis()-lastBeat)<LINK_MS;}
void disableMotors(){
  digitalWrite(STANDBY,LOW);
  analogWrite(PWM_L,0); analogWrite(PWM_R,0); pwmL=pwmR=0;
  integral=prevError=0; approaching=false;
}
void hold(byte next,byte why){
  disableMotors();
  mode=next; reason=why;
}
void faultStop(byte why){
  if(mode==RUN)hold(FAULT,why);
}
byte readPatchSignature(){
  byte bits=0;
  if(ir[0]>=55)bits|=4;
  if(ir[3]>=55||ir[4]>=55)bits|=2;
  if(ir[7]>=55)bits|=1;
  return bits;
}
void readLine(){
  long sum=0,weight=0;byte black=0;quality=0;
  for(byte i=0;i<8;i++){
    int r=analogRead(sensors[i]);raw[i]=r;
    if(mode==CAL){lowVal[i]=min(lowVal[i],r);highVal[i]=max(highVal[i],r);}
    int v=calibrated?constrain((long)(r-lowVal[i])*100L/(highVal[i]-lowVal[i]),0L,100L):r*100L/1023;
    ir[i]=(byte)v; if(v>=65)black++;
    quality=max(quality,ir[i]);if(v>16){sum+=v;weight+=(long)v*(i*10-35);}
  }
  error10=sum?weight/sum:0;
  if(mode==CAL && millis()-calStart>=7000){
    calibrated=true;
    for(byte i=0;i<8;i++)if(highVal[i]-lowVal[i]<120)calibrated=false;
    hold(IDLE,calibrated?0:7);
  }
  if(mode!=RUN)return;
  unsigned long now=millis();
  driveMs+=now-driveTick;driveTick=now;
  if(driveMs>MAX_LEG_MS){faultStop(6);return;}
  if(quality<42){disableMotors();if(++lostSamples>=3)faultStop(3);return;}
  lostSamples=0;
  if(!bar && driveMs>=450 && (station%3+1)==target && black>=5 && black<7){
    approaching=true;
  }
  if(black>=7){
    error10=0;
    if(!bar){
      if(driveMs<450){faultStop(5);return;}
      bar=true;barTime=millis();station=station%3+1;lastPatch=readPatchSignature();
      driveMs=0;approaching=false;
      if(station==target){hold(AT,0);return;}
    }else if(millis()-barTime>1200){faultStop(5);return;}
  }else if(black<=4){
    bar=false;
    if((prevError>8&&error10<-8)||(prevError<-8&&error10>8)){
      if(reversals<255)reversals++;
    }
  }
  integral=constrain(integral+error10,-120,120);
  int change=(kp*error10+kd*(error10-prevError))/10+ki*integral/100;
  prevError=error10;
  byte cruise=approaching?APPROACH_BASE:BASE;
  pwmL=constrain(cruise+change,0,LIMIT);pwmR=constrain(cruise-change,0,LIMIT);
  analogWrite(PWM_L,pwmL);analogWrite(PWM_R,pwmR);digitalWrite(STANDBY,HIGH);
}
void rangeCheck(){
  digitalWrite(TRIGGER,LOW);delayMicroseconds(3);digitalWrite(TRIGGER,HIGH);
  delayMicroseconds(10);digitalWrite(TRIGGER,LOW);
  unsigned long us=pulseIn(ECHO,HIGH,16000UL);
  cm=us/58;
  if(!cm)faultStop(4);else if(cm<CLEAR_CM)faultStop(2);
}
bool applyCommand(char *s){
  if(!strcmp(s,"TL1 H")){lastBeat=millis();return true;}
  if(!strcmp(s,"TL1 STOP")){
    if(mode==FAULT && (reason==5||reason==6))station=target=0;
    if(mode!=LOCK)prior=mode;
    hold(LOCK,8);return true;
  }
  if(mode==LOCK){
    if(!strcmp(s,"TL1 RESET")&&!armed){
      hold(prior==AT?AT:(target?PAUSE:IDLE),0);return true;
    }
    return false;
  }
  if(!linked())return false;
  if(!strcmp(s,"TL1 PAUSE")){if(mode!=RUN)return false;hold(PAUSE,0);return true;}
  if(!strcmp(s,"TL1 CLEAR")&&mode==FAULT){
    if(reason==6||reason==5){station=target=0;hold(IDLE,0);}
    else hold(PAUSE,0);
    return true;
  }
  if(mode==CAL||mode==RUN||mode==FAULT)return false;
  if(!strcmp(s,"TL1 HANDOVER")&&mode==AT){target=0;hold(IDLE,0);return true;}
  if(!armed && mode==IDLE){
    if(!strcmp(s,"TL1 CAL")){
      calibrated=false;station=0;bar=false;reversals=0;
      for(byte i=0;i<8;i++){lowVal[i]=1023;highVal[i]=0;}
      calStart=millis();hold(CAL,0);return true;
    }
    if(!strncmp(s,"TL1 HOME ",9)&&strlen(s)==10&&s[9]>='1'&&s[9]<='3'){
      station=s[9]-'0';bar=true;driveMs=0;reason=0;reversals=0;return true;
    }
    if(!strncmp(s,"TL1 PID ",8)){
      int p,i,d;char extra;
      if(sscanf(s+8,"%d %d %d %c",&p,&i,&d,&extra)==3&&p>=5&&p<=25&&i>=0&&i<=3&&d>=0&&d<=15){
        kp=p;ki=i;kd=d;reversals=0;return true;
      }
      return false;
    }
  }
  if(!armed||!calibrated||!station||cm<CLEAR_CM||quality<42)return false;
  if(!strncmp(s,"TL1 GO ",7)&&strlen(s)==8&&s[7]>='1'&&s[7]<='3'&&mode==IDLE){
    byte dest=s[7]-'0';if(dest==station)return false;
    target=dest;driveMs=0;reversals=0;approaching=false;
  }else if(strcmp(s,"TL1 RESUME")||mode!=PAUSE||!target)return false;
  lostSamples=0;driveTick=barTime=millis();prevError=error10;reason=0;mode=RUN;return true;
}
void command(char *s){
  if(!strncmp(s,"TL1 #",5)){
    char *end=nullptr;
    long seq=strtol(s+5,&end,10);
    if(seq>0 && seq<=65535 && end && *end==' '){
      char unwrapped[48];
      snprintf(unwrapped,sizeof(unwrapped),"TL1 %s",end+1);
      bool accepted=applyCommand(unwrapped);
      if(accepted)lastAckSeq=(unsigned int)seq;
      Serial.print(F("TL1,ACK,"));Serial.print(seq);
      Serial.print(',');Serial.print(accepted?1:0);Serial.println();
      return;
    }
  }
  applyCommand(s);
}
void report(){
  Serial.print(F("TL1,"));Serial.print(mode);Serial.print(',');Serial.print(station);
  Serial.print(',');Serial.print(target);Serial.print(',');Serial.print(reason);
  Serial.print(',');Serial.print(armed);Serial.print(',');Serial.print(calibrated);
  Serial.print(',');Serial.print(cm);Serial.print(',');Serial.print(pwmL);
  Serial.print(',');Serial.print(pwmR);Serial.print(',');Serial.print(error10);
  Serial.print(',');Serial.print(kp);Serial.print(',');Serial.print(ki);
  Serial.print(',');Serial.print(kd);Serial.print(',');Serial.print(linked());
  for(byte i=0;i<8;i++){Serial.print(',');Serial.print(ir[i]);}
  Serial.println();
  Serial.print(F("TL1E,"));Serial.print(lastAckSeq);Serial.print(',');Serial.print(reversals);
  Serial.print(',');Serial.print(approaching);Serial.print(',');Serial.print(quality);
  Serial.print(',');Serial.print(lastPatch);Serial.println();
}
void setup(){
  const byte outputs[]={STANDBY,PWM_L,PWM_R,A1PIN,A2PIN,B1PIN,B2PIN,TRIGGER};
  for(byte k=0;k<sizeof(outputs);k++){pinMode(outputs[k],OUTPUT);digitalWrite(outputs[k],LOW);}
  pinMode(ENABLE,INPUT_PULLUP);pinMode(ECHO,INPUT);disableMotors();
  digitalWrite(A1PIN,HIGH);digitalWrite(B1PIN,HIGH);Serial.begin(115200);
}
void loop(){
  if(digitalRead(ENABLE)==HIGH){seenOpen=true;armed=false;}else armed=seenOpen;
  if(!armed)faultStop(9);
  if(!linked())faultStop(1);
  if(millis()-lastPing>=75){lastPing=millis();rangeCheck();}
  for(byte n=0;n<40&&Serial.available();n++){
    char ch=Serial.read();
    if(ch=='\n'){
      if(!overflow){buffer[used]=0;command(buffer);}
      used=0;overflow=false;
    }else if(ch!='\r'){
      if(ch<32||ch>126||used==sizeof(buffer)-1)overflow=true;
      else if(!overflow)buffer[used++]=ch;
    }
  }
  if(millis()-lastRead>=10){lastRead=millis();readLine();}
  if(millis()-lastReport>=100){lastReport=millis();report();}
}
