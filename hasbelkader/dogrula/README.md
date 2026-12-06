# Hasbelkader dağıtım doğrulayıcı / deal verifier

Hasbelkader kart oyunlarının (Pişti, Batak, King, 51) dağıttığı desteleri
uygulamadan bağımsız olarak yeniden hesaplayan açık kaynak (MIT) Python
betiği. Yalnızca standart kitaplığı kullanır, internete bağlanmaz.

Open-source (MIT) Python script that recomputes the decks dealt by the
Hasbelkader card games, independently of the app. Standard library only, no
network.

```
python verify.py kayit.txt
python verify.py --deck <key hex> <seed> 52
```

Sayfa / page: https://unit399.github.io/hasbelkader/dogrula/ ·
Yöntem / scheme: [SPEC.md](SPEC.md) · Örnek / sample: [ornek_kayit.txt](ornek_kayit.txt)
