import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { Placeholder } from '../../components/Placeholder';
import { Routes } from '../../navigation/routes';

export function HomeScreen() {
  const navigation = useNavigation();
  return (
    <Placeholder
      eyebrow="Today"
      title="Focus Score"
      description="The hero metric (0–100) and spine of the app: block status, routine progress, quick entry to journal + soundwaves. (Built in step 3.)"
      actions={[
        {
          label: 'Blocker setup',
          onPress: () => navigation.navigate(Routes.BlockerSetup),
          variant: 'ghost',
        },
        {
          label: 'Settings',
          onPress: () => navigation.navigate(Routes.Settings),
          variant: 'ghost',
        },
      ]}
    />
  );
}
