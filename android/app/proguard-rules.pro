# Keep Kotlinx Serialization models & serializers
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.msrp.player.model.**$$serializer { *; }
-keepclassmembers class com.msrp.player.model.** {
    *** Companion;
}
-keepclasseswithmembers class com.msrp.player.model.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.msrp.player.data.JpAlbumEntry** { *; }
-keep,includedescriptorclasses class com.msrp.player.data.JpSongEntry** { *; }
-keepclasseswithmembers class com.msrp.player.data.Jp* {
    kotlinx.serialization.KSerializer serializer(...);
}

# OkHttp / Conscrypt optional warnings
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
