package Arquitectura {
    private import ScalarValues::*;
    private import TiposDron::*;
    part def Dron {
        attribute masa : Real;
        part motor : MotorInexistente;
        part control : Control;
        part bateria;
        connection enlace connect control to motor;
    }
    part dron : Dron;
}
