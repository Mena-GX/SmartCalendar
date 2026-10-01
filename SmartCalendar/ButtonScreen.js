import { StyleSheet, Text, View, Pressable } from 'react-native';

export default function ButtonScreen({ navigation }) {
  return (
    <View style={styles.container}>
          <Text>SmartCalendar</Text>

          <Pressable
            style={styles.card}
            onPress={() => navigation.navigate('Home')}
          >
            <Text>Home Screen Button</Text>
          </Pressable>

          <Pressable
            style={styles.card}
            onPress={() => navigation.navigate('Create')}
          >
            <Text>Create Screen Button</Text>
          </Pressable>

          <Pressable
            style={styles.card}
            onPress={() => navigation.navigate('Notifications')}
          >
            <Text>Notification Screen Button</Text>
          </Pressable>

          <Pressable
            style={styles.card}
            onPress={() => navigation.navigate('Profile')}
          >
            <Text>Profile Screen Button</Text>
          </Pressable>

          <Pressable
            style={styles.card}
            onPress={() => navigation.navigate('MonthCalendar')}
          >
            <Text>Month Screen Button</Text>
          </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },

  card: {
    backgroundColor: 'grey',
    padding: 5,
    margin: 10,
  },
});