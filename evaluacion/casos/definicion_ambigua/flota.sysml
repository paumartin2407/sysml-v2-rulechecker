package Flota {
    private import ScalarValues::*;
    private import Modulos::*;
    part def Vehiculo {
        attribute peso : Real;
        part rotor : Rotor;
        part sensor : Sensor;
        part reserva;
        part camara : Sensor;
        connection bus connect rotor to sensor;
    }
    part aeronave : Vehiculo;
    part def Carga { attribute volumen : Real; }
    part def Vehiculo { attribute peso; }
}
