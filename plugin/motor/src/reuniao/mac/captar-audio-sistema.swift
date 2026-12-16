// Capta só o áudio do sistema (o que sai na caixa de som ou no fone), sem tela, pelo Core Audio
// process tap (macOS 14.2+). Saída: PCM 16 kHz mono Int16 LE no stdout; "PRONTO" ou "ERRO" no stderr.
// Compilar: scripts/build-captar-audio.sh (universal arm64 + x86_64, assinatura ad hoc).
import AudioToolbox
import CoreAudio
import Foundation

func falhar(_ msg: String, _ st: OSStatus) -> Never {
  FileHandle.standardError.write("ERRO \(msg) (\(st))\n".data(using: .utf8)!); exit(2)
}
func propriedade<T>(_ obj: AudioObjectID, _ sel: AudioObjectPropertySelector, _ valor: inout T) -> OSStatus {
  var end = AudioObjectPropertyAddress(mSelector: sel, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
  var tam = UInt32(MemoryLayout<T>.size)
  return AudioObjectGetPropertyData(obj, &end, 0, nil, &tam, &valor)
}

let desc = CATapDescription(stereoGlobalTapButExcludeProcesses: [])
desc.uuid = UUID()
desc.muteBehavior = .unmuted
desc.isPrivate = true
var tap = AudioObjectID(kAudioObjectUnknown)
var st = AudioHardwareCreateProcessTap(desc, &tap)
if st != noErr { falhar("tap", st) }

var formato = AudioStreamBasicDescription()
st = propriedade(tap, kAudioTapPropertyFormat, &formato)
if st != noErr { falhar("formato", st) }

var saida = AudioObjectID(0)
st = propriedade(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultSystemOutputDevice, &saida)
if st != noErr { falhar("saida", st) }
var uidSaida: CFString = "" as CFString
st = propriedade(saida, kAudioDevicePropertyDeviceUID, &uidSaida)
if st != noErr { falhar("uid", st) }

let agregado: [String: Any] = [
  kAudioAggregateDeviceNameKey: "LegalSquad Reuniao",
  kAudioAggregateDeviceUIDKey: UUID().uuidString,
  kAudioAggregateDeviceMainSubDeviceKey: uidSaida as String,
  kAudioAggregateDeviceIsPrivateKey: true,
  kAudioAggregateDeviceIsStackedKey: false,
  kAudioAggregateDeviceTapAutoStartKey: true,
  kAudioAggregateDeviceSubDeviceListKey: [[kAudioSubDeviceUIDKey: uidSaida as String]],
  kAudioAggregateDeviceTapListKey: [[kAudioSubTapDriftCompensationKey: true, kAudioSubTapUIDKey: desc.uuid.uuidString]],
]
var dispositivo = AudioObjectID(0)
st = AudioHardwareCreateAggregateDevice(agregado as CFDictionary, &dispositivo)
if st != noErr { falhar("agregado", st) }

let taxa = formato.mSampleRate
let canais = Int(formato.mChannelsPerFrame)
let passo = taxa / 16000.0
var fase = 0.0
let fila = DispatchQueue(label: "saida")
FileHandle.standardError.write("PRONTO \(Int(taxa)) Hz \(canais) canais\n".data(using: .utf8)!)

var proc: AudioDeviceIOProcID?
st = AudioDeviceCreateIOProcIDWithBlock(&proc, dispositivo, nil) { _, entrada, _, _, _ in
  let lista = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: entrada))
  guard lista.count > 0, let dados = lista[0].mData else { return }
  let intercalado = lista.count == 1
  let quadros = intercalado ? Int(lista[0].mDataByteSize) / (4 * max(canais, 1)) : Int(lista[0].mDataByteSize) / 4
  var mono = [Float](repeating: 0, count: quadros)
  if intercalado {
    let p = dados.assumingMemoryBound(to: Float.self)
    for i in 0..<quadros { var s: Float = 0; for c in 0..<canais { s += p[i * canais + c] }; mono[i] = s / Float(canais) }
  } else {
    for b in lista { if let d = b.mData { let p = d.assumingMemoryBound(to: Float.self); for i in 0..<quadros { mono[i] += p[i] / Float(lista.count) } } }
  }
  var out = [Int16]()
  while fase < Double(quadros) {
    let v = max(-1, min(1, mono[Int(fase)]))
    out.append(Int16(v * 32767)); fase += passo
  }
  fase -= Double(quadros)
  let bytes = out.withUnsafeBufferPointer { Data(buffer: $0) }
  fila.async { FileHandle.standardOutput.write(bytes) }
}
if st != noErr { falhar("ioproc", st) }
st = AudioDeviceStart(dispositivo, proc)
if st != noErr { falhar("start", st) }

signal(SIGTERM) { _ in exit(0) }
signal(SIGINT) { _ in exit(0) }
dispatchMain()
