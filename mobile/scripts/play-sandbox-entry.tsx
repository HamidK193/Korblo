import { registerRootComponent } from 'expo';
import { ScrollView } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { PlayLicensePurchase } from '../src/components/play-license-purchase';

function PlaySandbox() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#ffffff' }}>
        <ScrollView contentContainerStyle={{ padding: 22 }}>
          <PlayLicensePurchase />
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

registerRootComponent(PlaySandbox);
