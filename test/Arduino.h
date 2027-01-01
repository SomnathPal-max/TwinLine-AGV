#pragma once
#include <stdint.h>
#include <stdio.h>
#include <assert.h>
#include <string>
#include <algorithm>
using std::min;
using std::max;
typedef uint8_t byte;
enum{LOW=0,HIGH=1,INPUT,OUTPUT,INPUT_PULLUP,A0=14,A1,A2,A3,A4,A5,A6,A7};
#define F(x) x
#define constrain(x,l,h) ((x)<(l)?(l):((x)>(h)?(h):(x)))
unsigned long nowMs=100,echoUs=4400;
int enabled=1,vals[8]={0},pins[32]={};
unsigned long millis(){return nowMs;}
void delayMicroseconds(unsigned long){}
void pinMode(byte,int){}
int digitalRead(byte){return enabled;}
void digitalWrite(byte p,int v){pins[p]=v;}
void analogWrite(byte p,int v){pins[p]=v;}
int analogRead(byte p){return vals[p-A0];}
unsigned long pulseIn(byte,int,unsigned long){return echoUs;}
struct SerialStub{
 std::string last;
 void begin(long){}
 int available(){return 0;}
 char read(){return 0;}
 void print(char v){last+=v;}
 void print(const char *v){last+=v;}
 template<class T>void print(T n){last+=std::to_string(n);}
 void println(){last+="\n";}
} Serial;

