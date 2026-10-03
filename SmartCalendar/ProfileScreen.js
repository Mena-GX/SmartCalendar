import { StyleSheet, Text, View, Pressable, Image } from 'react-native';

export default function ProfileScreen(){
    return(
        <View style={styles.container}>
            <Text style={styles.title}>Profile</Text>

            <View style={styles.profilePicture}>
                <Image
                    source={require('./default_profile_image.png')}
                    style={styles.image}
                />
            </View>

            <Text>Name LastName</Text>
            <Text>Username: @username</Text>
            <Text>Email: email@email.com</Text>

            <Pressable>
                <Text>Edit Profile</Text>
            </Pressable>

            <View style={styles.line}/>

            <Pressable>
                <Text>Settings</Text>
            </Pressable>

            <Pressable>
                <Text>Log Out</Text>
            </Pressable>

            <View style={styles.line}/>

            <Pressable>
                <Text>Delete Account</Text>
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
    padding: 10,
  },

  title: {
    fontSize: 25,
    fontWeight: 'bold',
  },

  profilePicture: {
    margin: 10,
    overflow: 'hidden',
    width: 150,
    height: 150,
    borderRadius: '50%',
    
  },

  image: {
    width: '100%',
    height:'100%',
    objectFit: 'fill',
  },

  line: {
        height: 2,
        backgroundColor: 'grey',
        width: '100%',
    },

});