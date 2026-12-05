
package Flota {
    private import ScalarValues::*;
    private import Modulos::*;
    part def Plataforma {
        attribute peso : Real;
        part rotor : Rotor;
        part sensor : Sensor;
        part reserva;
        part camara : Sensor;
        connection bus connect rotor to sensor;
    }
    part aeronave : Plataforma;
    part def Carga { attribute volumen : Real; }
    part def Plataforma { attribute peso; }
}
